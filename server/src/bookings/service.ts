import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { maxTicketsPerAccountPerEvent } from '../../../shared/booking-limits.ts';
import { runInWriteTransaction } from '../database.ts';
import { eventColumns, type EventRecord } from '../events/event-record.ts';

export type BookingFailure =
  | 'EVENT_NOT_FOUND'
  | 'EVENT_STARTED'
  | 'TICKET_LIMIT_EXCEEDED'
  | 'INSUFFICIENT_SEATS'
  | 'BOOKING_TOTAL_TOO_LARGE'
  | 'SEAT_LIMIT_EXCEEDED'
  | 'BOOKING_NOT_FOUND'
  | 'FORBIDDEN'
  | 'BOOKING_CHANGED'
  | 'INVALID_RELEASE_COUNT'
  | 'BOOKING_ALREADY_CANCELLED';

type Result<T> = { value: T } | { error: BookingFailure };

type BookingRecord = {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  releasedTickets: number;
  totalPriceCents: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
};

type Booking = Omit<BookingRecord, 'totalPriceCents' | 'releasedTickets'> & { totalPrice: number; releasedTickets?: number };
type BookingChange = { booking: Booking; seatsAvailable: number };
type PriceChange = { currentTicketPrice: number };
type ReleaseSelection = { tickets: number; expectedTickets: number };
type BookingForCancellation = BookingRecord & { eventStartsAt: string; seatsAvailable: number };
type BookingHistoryRow = BookingRecord & {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  deletedAt: string | null;
};

const bookingColumns = `b.id, b.user_id AS userId, b.event_id AS eventId, b.tickets,
                        b.released_tickets AS releasedTickets, b.total_price_cents AS totalPriceCents,
                        b.booked_at AS bookedAt, b.status`;

function serializeBooking({ tickets, releasedTickets, totalPriceCents, ...booking }: BookingRecord): Booking {
  const remaining = tickets - releasedTickets;
  const remainingPriceCents = (totalPriceCents / tickets) * remaining;
  return {
    ...booking, tickets: remaining, totalPrice: remainingPriceCents / 100,
    ...(releasedTickets > 0 ? { releasedTickets } : {}),
  };
}

export function createBookingService(database: DatabaseSync) {
  const activeEvent = database.prepare(`SELECT ${eventColumns} FROM events WHERE id = ? AND deleted_at IS NULL`);
  const updateSeats = database.prepare('UPDATE events SET seats_available = ? WHERE id = ?');
  const insertBooking = database.prepare(`
    INSERT INTO bookings (id, user_id, event_id, tickets, total_price_cents, booked_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const countReservedSeats = database.prepare(`
    SELECT COALESCE(SUM(tickets - released_tickets), 0) AS seats FROM bookings WHERE event_id = ? AND status = 'confirmed'
  `);
  const countAccountTickets = database.prepare(`
    SELECT COALESCE(SUM(tickets - released_tickets), 0) AS tickets FROM bookings
    WHERE event_id = ? AND user_id = ? AND status = 'confirmed'
  `);
  const selectHistory = database.prepare(`
    SELECT ${bookingColumns}, e.code, e.name, e.venue, e.category,
           e.starts_at AS startsAt, e.deleted_at AS deletedAt
    FROM bookings AS b JOIN events AS e ON e.id = b.event_id
    WHERE b.user_id = ?
    ORDER BY b.booked_at DESC, b.id DESC
  `);
  const selectForCancellation = database.prepare(`
    SELECT ${bookingColumns}, e.starts_at AS eventStartsAt, e.seats_available AS seatsAvailable
    FROM bookings AS b JOIN events AS e ON e.id = b.event_id
    WHERE b.id = ?
  `);
  const markCancelled = database.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?");
  const updateReleasedTickets = database.prepare('UPDATE bookings SET released_tickets = ? WHERE id = ?');

  function book(eventId: string, userId: string, tickets: number, expectedPriceCents?: number): Result<BookingChange> | PriceChange {
    return runInWriteTransaction<Result<BookingChange> | PriceChange>(database, () => {
      const event = activeEvent.get(eventId) as EventRecord | undefined;
      if (!event) return { error: 'EVENT_NOT_FOUND' };

      const bookedAt = new Date().toISOString();
      if (event.startsAt <= bookedAt) return { error: 'EVENT_STARTED' };

      const accountTickets = Number(countAccountTickets.get(eventId, userId)?.tickets ?? 0);
      if (tickets > maxTicketsPerAccountPerEvent - accountTickets) return { error: 'TICKET_LIMIT_EXCEEDED' };
      if (tickets > event.seatsAvailable) return { error: 'INSUFFICIENT_SEATS' };
      if (expectedPriceCents !== undefined && event.ticketPriceCents !== expectedPriceCents) {
        return { currentTicketPrice: event.ticketPriceCents / 100 };
      }

      // Keep the price at purchase in the booking record.
      const totalPriceCents = event.ticketPriceCents * tickets;
      if (!Number.isSafeInteger(totalPriceCents)) return { error: 'BOOKING_TOTAL_TOO_LARGE' };

      const id = randomUUID();
      const seatsAvailable = event.seatsAvailable - tickets;
      updateSeats.run(seatsAvailable, eventId);
      insertBooking.run(id, userId, eventId, tickets, totalPriceCents, bookedAt);

      const booking = serializeBooking({ id, userId, eventId, tickets, totalPriceCents, releasedTickets: 0, bookedAt, status: 'confirmed' });
      return { value: { booking, seatsAvailable } };
    });
  }

  function addSeats(eventId: string, seats: number): Result<EventRecord> {
    return runInWriteTransaction<Result<EventRecord>>(database, () => {
      const event = activeEvent.get(eventId) as EventRecord | undefined;
      if (!event) return { error: 'EVENT_NOT_FOUND' };

      // Include reserved seats so future cancellations can always return them.
      const reservedSeats = Number(countReservedSeats.get(eventId)?.seats ?? 0);
      if (seats > Number.MAX_SAFE_INTEGER - event.seatsAvailable - reservedSeats) {
        return { error: 'SEAT_LIMIT_EXCEEDED' };
      }

      const seatsAvailable = event.seatsAvailable + seats;
      updateSeats.run(seatsAvailable, eventId);
      return { value: { ...event, seatsAvailable } };
    });
  }

  function list(userId: string) {
    const rows = selectHistory.all(userId) as BookingHistoryRow[];
    return rows.map(({ code, name, venue, category, startsAt, deletedAt, ...booking }) => ({
      ...serializeBooking(booking),
      event: { id: booking.eventId, code, name, venue, category, startsAt, deleted: deletedAt !== null },
    }));
  }

  function cancel(bookingId: string, userId: string, selection?: ReleaseSelection): Result<BookingChange> {
    return runInWriteTransaction<Result<BookingChange>>(database, () => {
      const record = selectForCancellation.get(bookingId) as BookingForCancellation | undefined;
      if (!record) return { error: 'BOOKING_NOT_FOUND' };

      const { eventStartsAt, seatsAvailable: currentSeats, ...booking } = record;
      if (booking.userId !== userId) return { error: 'FORBIDDEN' };
      if (booking.status === 'cancelled') return { error: 'BOOKING_ALREADY_CANCELLED' };
      if (eventStartsAt <= new Date().toISOString()) return { error: 'EVENT_STARTED' };

      const heldTickets = booking.tickets - booking.releasedTickets;
      if (selection && selection.expectedTickets !== heldTickets) return { error: 'BOOKING_CHANGED' };
      if (selection && selection.tickets >= heldTickets) return { error: 'INVALID_RELEASE_COUNT' };

      const releasedNow = selection?.tickets ?? heldTickets;
      const seatsAvailable = currentSeats + releasedNow;
      // Leave the original quantity and purchase total intact for future releases.
      if (selection) {
        booking.releasedTickets += releasedNow;
        updateReleasedTickets.run(booking.releasedTickets, bookingId);
      } else {
        booking.status = 'cancelled';
        markCancelled.run(bookingId);
      }
      updateSeats.run(seatsAvailable, booking.eventId);

      return { value: { booking: serializeBooking(booking), seatsAvailable } };
    });
  }

  return { book, addSeats, list, cancel };
}
