import { useEffect, useState } from 'react';
import { CalendarDays, MapPin, Ticket } from 'lucide-react';
import { ApiError, requestErrorMessage, requestJson, type EventSummary } from './api';
import { formatEventDate, formatPrice } from './format';

type EventListState =
  | { status: 'loading' }
  | { status: 'ready'; events: EventSummary[] }
  | { status: 'error'; message: string };

function EventCard({ event }: { event: EventSummary }) {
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
          <p className="font-display text-xl font-bold">{formatPrice(event.ticketPrice)}</p>
          <p className="text-sm font-semibold text-muted">
            {event.seatsAvailable === 0 ? 'Sold out' : `${event.seatsAvailable} ${event.seatsAvailable === 1 ? 'seat' : 'seats'} available`}
          </p>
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
  const [state, setState] = useState<EventListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    requestJson<{ events: EventSummary[] }>('/api/events', { token, signal: request.signal })
      .then(({ events }) => {
        if (!request.signal.aborted) setState({ status: 'ready', events });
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
  }, [token, onSessionExpired, attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((previous) => previous + 1);
  }

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <h1 className="mb-8 font-display text-4xl font-bold tracking-[-0.055em] sm:text-6xl">Upcoming events</h1>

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
          <p className="font-display text-2xl font-bold">No upcoming events</p>
          <p className="text-sm text-muted">Check back for newly scheduled events.</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {state.events.map((event) => <EventCard event={event} key={event.id} />)}
        </div>
      ))}
    </main>
  );
}
