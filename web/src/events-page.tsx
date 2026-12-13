import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CircleCheck, MapPin, Ticket } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, requestErrorMessage, requestJson, type BookingReceipt, type EventSummary } from './api';
import { BookingDialog } from './booking-dialog';
import { bookingAvailability, eventSearchPath, groupSizeForSearch } from './event-discovery';
import { FeaturedEvents } from './featured-events';
import { eventImage } from './event-art';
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
    <article className="event-card group">
      <div className="relative aspect-[1.95] overflow-hidden bg-mist">
        <img src={eventImage(event)} alt="" loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        <div className="absolute inset-0 bg-linear-to-b from-black/20 via-transparent to-transparent" />
        <time dateTime={event.startsAt} aria-hidden="true" className="absolute top-4 left-4 grid min-w-12 justify-items-center rounded-xl bg-white px-2 py-2 leading-none shadow-md">
          <span className="text-[.67rem] font-extrabold tracking-wider text-brand uppercase">
            {new Date(event.startsAt).toLocaleString('en-IN', { month: 'short' })}
          </span>
          <span className="mt-1 text-xl leading-none font-extrabold">{new Date(event.startsAt).getDate()}</span>
        </time>
        {(availability !== 'available' || event.seatsAvailable <= 5) && (
          <span className="absolute top-4 right-4 rounded-full bg-ink/85 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
            {availability === 'available' ? 'Only ' + event.seatsAvailable + ' left' : seatLabel}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold">
          <span className="font-bold tracking-wide text-brand capitalize">{event.category}</span>
          <span className="flex items-center gap-1.5 text-muted"><Ticket size={15} />{seatLabel}</span>
        </div>
        <h2 className="text-[1.28rem] leading-tight font-bold tracking-[-.035em] wrap-anywhere">{event.name}</h2>
        <div className="mt-3 flex flex-col gap-2 text-sm text-muted">
          <p className="flex items-start gap-2.5">
            <CalendarDays className="mt-0.5 shrink-0" size={17} aria-hidden="true" />
            <time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
          </p>
          <p className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 shrink-0" size={17} aria-hidden="true" />
            <span className="min-w-0 wrap-break-word">{event.venue}</span>
          </p>
        </div>
        <div className="mt-auto pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-4">
            <div>
              <p className="text-xl font-extrabold tracking-tight">
                {formatPrice(event.ticketPrice * (groupSize ?? 1))}
                {groupSize
                  ? <span className="ml-1 text-sm font-medium text-muted">for {groupSize} {groupSize === 1 ? 'ticket' : 'tickets'}</span>
                  : event.ticketPrice > 0 && <span className="ml-1 text-sm font-medium text-muted">/ ticket</span>}
              </p>
              {groupSize && groupSize > 1 && <p className="text-xs text-muted">{formatPrice(event.ticketPrice)} per ticket</p>}
            </div>
            <button type="button" className="button-primary min-h-10 px-5 text-sm" aria-label={`Book tickets for ${event.name}`}
              disabled={availability !== 'available'} onClick={() => onBook(event)}>
              Book
            </button>
          </div>
        </div>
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
    window.scrollTo(0, 0);
    retry();
  }

  return (
    <main id="main-content" className="page-width pt-5 pb-16 sm:pt-7">
      {confirmation && (
        <p role="status" className="mb-5 flex items-start gap-2 rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-800">
          <CircleCheck size={19} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{confirmation} <Link to="/bookings" className="rounded underline underline-offset-2">View my bookings</Link></span>
        </p>
      )}

      {path === '/api/events' && <FeaturedEvents events={events} now={now} onBook={showBooking} />}
      <EventFilters key={filters.get('name')} filters={filters} onChange={(next) => {
        if (next.toString() !== filters.toString()) {
          setConfirmation('');
          setFilters(next);
          window.scrollTo(0, 0);
        }
      }} />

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
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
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
