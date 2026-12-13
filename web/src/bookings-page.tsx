import { useMemo, useRef, useState } from 'react';
import { CalendarDays, MapPin, Ticket } from 'lucide-react';
import { Link } from 'react-router';
import { ActionDialog } from './action-dialog';
import { ApiError, requestErrorMessage, requestJson, type BookingHistoryEntry } from './api';
import { canCancelBooking } from './booking-eligibility';
import { formatEventDate, formatPrice } from './format';
import { useApiResource, type ProtectedPageProps } from './use-api-resource';
import { useDeadlineClock } from './use-deadline-clock';

const noBookings: BookingHistoryEntry[] = [];

interface BookingCardProps {
  booking: BookingHistoryEntry;
  now: number;
  onCancel: (booking: BookingHistoryEntry) => void;
}

function BookingCard({ booking, now, onCancel }: BookingCardProps) {
  const { event } = booking;
  const cancelled = booking.status === 'cancelled';

  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-[1.6rem] border border-line bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <h2 className="min-w-0 font-display text-2xl font-bold wrap-break-word">{event.name}</h2>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${cancelled ? 'bg-zinc-100 text-muted' : 'bg-emerald-50 text-emerald-800'}`}>
          {cancelled ? 'Cancelled' : 'Confirmed'}
        </span>
      </div>
      <div className="grid gap-2 text-sm text-muted">
        <p className="flex items-start gap-2"><CalendarDays size={17} aria-hidden="true" className="mt-0.5 shrink-0" />
          <time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
        </p>
        <p className="flex items-start gap-2"><MapPin size={17} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span className="min-w-0 wrap-break-word">{event.venue}</span>
        </p>
        {event.deleted && <p className="text-sm font-semibold">Event removed from the catalog</p>}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
        <div>
          <p className="font-semibold">{booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} · {formatPrice(booking.totalPrice)}</p>
          <p className="text-xs text-muted">Booked <time dateTime={booking.bookedAt}>{formatEventDate(booking.bookedAt)}</time></p>
        </div>
        {canCancelBooking(booking, now) && (
          <button type="button" onClick={() => onCancel(booking)} className="button-secondary text-sm text-danger"
            aria-label={`Cancel booking for ${event.name}`}>
            Cancel booking
          </button>
        )}
      </div>
    </article>
  );
}

interface CancelBookingDialogProps extends ProtectedPageProps {
  booking: BookingHistoryEntry;
  now: number;
  onDismiss: () => void;
  onComplete: () => void;
  onBookingChanged: () => void;
}

function CancelBookingDialog({ booking, now, token, onDismiss, onComplete, onBookingChanged, onSessionExpired }: CancelBookingDialogProps) {
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const eligible = canCancelBooking(booking, now) && !unavailable;

  async function confirm() {
    if (submitting.current || !eligible) return;
    if (!canCancelBooking(booking, Date.now())) {
      setUnavailable(true);
      setError('This event has already started.');
      onBookingChanged();
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await requestJson(`/api/bookings/${encodeURIComponent(booking.id)}/cancel`, { method: 'POST', token });
      onComplete();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        onSessionExpired();
        return;
      }
      if (failure instanceof ApiError && [403, 404, 409].includes(failure.status)) {
        setUnavailable(true);
        onBookingChanged();
      }
      setError(requestErrorMessage(failure));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <ActionDialog title="Cancel booking" busy={busy} onDismiss={onDismiss}>
      <div className="grid gap-5">
        <p className="text-muted">Cancel {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} for{' '}
          <strong className="text-ink">{booking.event.name}</strong>?</p>
        {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-danger">{error}</p>}
        {!eligible && !error && <p role="status" className="text-sm text-muted">This booking can no longer be cancelled.</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="button-secondary" disabled={busy} onClick={onDismiss}>Keep booking</button>
          <button type="button" className="button-danger" disabled={busy || !eligible} onClick={confirm}>
            {busy ? 'Cancelling…' : 'Confirm cancellation'}
          </button>
        </div>
      </div>
    </ActionDialog>
  );
}

export function BookingsPage({ token, onSessionExpired }: ProtectedPageProps) {
  const { state, reload } = useApiResource<{ bookings: BookingHistoryEntry[] }>('/api/bookings/me', { token, onSessionExpired });
  const [selected, setSelected] = useState<BookingHistoryEntry | null>(null);
  const [notice, setNotice] = useState('');
  const bookings = state.status === 'ready' ? state.data.bookings : noBookings;
  const deadlines = useMemo(() => [
    ...bookings.filter(({ status }) => status === 'confirmed').map(({ event }) => event.startsAt),
    ...(selected ? [selected.event.startsAt] : []),
  ], [bookings, selected]);
  const now = useDeadlineClock(deadlines);

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <h1 className="mb-8 font-display text-4xl font-bold tracking-[-0.055em] sm:text-6xl">My bookings</h1>
      {notice && <p role="status" className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-800">{notice}</p>}
      {state.status === 'loading' && <p role="status" className="rounded-2xl border border-line bg-white p-8 text-muted">Loading bookings…</p>}
      {state.status === 'error' && (
        <div className="rounded-2xl border border-line bg-white p-8">
          <p role="alert" className="mb-4 font-semibold text-danger">{state.message}</p>
          <button type="button" className="button-secondary" onClick={reload}>Try again</button>
        </div>
      )}
      {state.status === 'ready' && (bookings.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {bookings.map((booking) => <BookingCard key={booking.id} booking={booking} now={now} onCancel={setSelected} />)}
        </div>
      ) : (
        <div className="grid justify-items-center gap-3 rounded-[1.6rem] border border-line bg-white p-12 text-center">
          <Ticket size={33} className="text-brand" aria-hidden="true" />
          <p className="font-display text-2xl font-bold">No bookings yet</p>
          <Link to="/events" className="button-primary mt-2">Explore events</Link>
        </div>
      ))}
      {selected && (
        <CancelBookingDialog booking={selected} now={now} token={token} onSessionExpired={onSessionExpired}
          onDismiss={() => setSelected(null)} onBookingChanged={reload} onComplete={() => {
            setSelected(null);
            setNotice('Booking cancelled. Seats returned to the event.');
            reload();
          }} />
      )}
    </main>
  );
}
