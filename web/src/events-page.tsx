import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CircleCheck, MapPin, Ticket } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, requestErrorMessage, requestJson, type BookingReceipt, type EventSummary } from './api';
import { BookingDialog } from './booking-dialog';
import { bookingAvailability, eventSearchPath, groupSizeForSearch } from './event-discovery';
import { EventFilters } from './event-filters';
import { formatEventDate, formatPrice } from './format';
import { useDeadlineClock } from './use-deadline-clock';

type EventListState =
  | { status: 'loading' }
  | { status: 'ready'; events: EventSummary[] }
  | { status: 'error'; message: string };

const noEvents: EventSummary[] = [];

function EventCard({ event, groupSize, now, onBook }: {
  event: EventSummary; groupSize: number | null; now: number; onBook: (event: EventSummary) => void;
}) {
  const availability = bookingAvailability(event, now);
  let seatLabel = `${event.seatsAvailable} ${event.seatsAvailable === 1 ? 'seat' : 'seats'} available`;
  if (availability === 'started') seatLabel = 'Started';
  else if (availability === 'sold-out') seatLabel = 'Sold out';

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-[1.6rem] border border-line bg-white">
      <div className="flex items-center justify-between gap-4 bg-mist px-6 py-4 text-brand-dark">
        <span className="min-w-0 text-sm font-bold wrap-break-word capitalize">{event.category}</span>
        <Ticket size={24} aria-hidden="true" className="shrink-0" />
      </div>
      <div className="flex flex-1 flex-col px-6 pt-6 pb-5">
        <h2 className="font-display text-2xl leading-snug font-bold tracking-tight wrap-break-word">{event.name}</h2>
        <div className="mt-4 flex flex-col gap-2 text-sm text-muted">
          <p className="flex items-start gap-2.5">
            <CalendarDays className="mt-0.5 shrink-0" size={17} aria-hidden="true" />
            <time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
          </p>
          <p className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 shrink-0" size={17} aria-hidden="true" />
            <span className="min-w-0 wrap-break-word">{event.venue}</span>
          </p>
        </div>
        <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2.5 pt-6">
          <div>
            <p className="font-display text-xl font-bold">
              {groupSize ? `${formatPrice(event.ticketPrice * groupSize)} for ${groupSize} ${groupSize === 1 ? 'ticket' : 'tickets'}`
                : formatPrice(event.ticketPrice)}
            </p>
            {groupSize && groupSize > 1 && <p className="text-sm text-muted">{formatPrice(event.ticketPrice)} per ticket</p>}
          </div>
          <p className="text-sm font-semibold text-muted">{seatLabel}</p>
        </div>
        <button type="button" className="button-primary mt-4 w-full" aria-label={`Book tickets for ${event.name}`}
          disabled={availability !== 'available'} onClick={() => onBook(event)}>
          Book
        </button>
      </div>
    </article>
  );
}

interface EventsPageProps {
  token: string;
  onSessionExpired: () => void;
}

export function EventsPage({ token, onSessionExpired }: EventsPageProps) {
  const [filters, setFilters] = useSearchParams();
  const [state, setState] = useState<EventListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [selectedEvent, setSelectedEvent] = useState<EventSummary | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const path = eventSearchPath(filters);
  const groupSize = groupSizeForSearch(filters);
  const events = state.status === 'ready' ? state.events : noEvents;
  const deadlines = useMemo(() => [
    ...events.map((event) => event.startsAt),
    ...(selectedEvent ? [selectedEvent.startsAt] : []),
  ], [events, selectedEvent]);
  const now = useDeadlineClock(deadlines);

  useEffect(() => {
    const request = new AbortController();
    setState({ status: 'loading' });
    requestJson<{ events: EventSummary[] }>(path, { token, signal: request.signal })
      .then(({ events }) => {
        if (!request.signal.aborted) {
          setState({ status: 'ready', events });
        }
      })
      .catch((error: unknown) => {
        if (request.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired();
          return;
        }
        setState({ status: 'error', message: requestErrorMessage(error) });
      });
    return () => request.abort();
  }, [path, token, onSessionExpired, attempt]);

  function retry() {
    setAttempt((previous) => previous + 1);
  }

  function showBooking(event: EventSummary) {
    if (bookingAvailability(event, Date.now()) === 'available') setSelectedEvent(event);
  }

  function bookingConfirmed({ booking }: BookingReceipt) {
    if (!selectedEvent) return;
    const label = booking.tickets === 1 ? 'ticket' : 'tickets';
    setConfirmation(`Booked ${booking.tickets} ${label} for ${selectedEvent.name}. Total: ${formatPrice(booking.totalPrice)}.`);
    setSelectedEvent(null);
    retry();
  }

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <h1 className="mb-8 font-display text-4xl font-bold tracking-[-0.055em] sm:text-6xl">Upcoming events</h1>
      <EventFilters key={filters.toString()} filters={filters} onChange={(next) => {
        if (next.toString() !== filters.toString()) setFilters(next);
      }} />

      {confirmation && (
        <p role="status" className="mb-5 flex items-start gap-2 rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-800">
          <CircleCheck size={19} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{confirmation} <Link to="/bookings" className="rounded underline underline-offset-2">View my bookings</Link></span>
        </p>
      )}

      {state.status === 'loading' && <p role="status" className="rounded-2xl border border-line bg-white p-8 text-muted">Loading events…</p>}

      {state.status === 'error' && (
        <div className="rounded-2xl border border-line bg-white p-8">
          <p role="alert" className="mb-4 font-semibold text-danger">{state.message}</p>
          <button className="button-secondary" type="button" onClick={retry}>Try again</button>
        </div>
      )}

      {state.status === 'ready' && (state.events.length === 0 ? (
        <div className="grid justify-items-center gap-3 rounded-[1.6rem] border border-line bg-white px-6 py-13 text-center">
          <CalendarDays size={32} className="text-brand" aria-hidden="true" />
          <p className="font-display text-2xl font-bold">{path.includes('?') ? 'No matching events' : 'No upcoming events'}</p>
          <p className="text-sm text-muted">{path.includes('?') ? 'Try adjusting the filters.' : 'Check back for newly scheduled events.'}</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {state.events.map((event) => <EventCard event={event} groupSize={groupSize} now={now} onBook={showBooking} key={event.id} />)}
        </div>
      ))}

      {selectedEvent && (
        <BookingDialog event={selectedEvent} initialTickets={groupSize ?? 1} token={token} now={now} onDismiss={() => setSelectedEvent(null)}
          onBooked={bookingConfirmed} onAvailabilityChanged={retry} onSessionExpired={onSessionExpired} />
      )}
    </main>
  );
}
