import { useMemo, useRef, useState } from 'react';
import { CalendarDays, MapPin, Ticket } from 'lucide-react';
import { Link } from 'react-router';
import { ActionDialog } from './action-dialog';
import { ApiError, requestErrorMessage, requestJson, type BookingHistoryEntry, type BookingReceipt } from './api';
import { canCancelBooking } from './booking-eligibility';
import { formatEventDate, formatPrice } from './format';
import { useApiResource, type ProtectedPageProps } from './use-api-resource';
import { useDeadlineClock } from './use-deadline-clock';

const noBookings: BookingHistoryEntry[] = [];
type BookingAction = 'cancel' | 'release';

function ticketCount(count: number): string {
  return `${count} ${count === 1 ? 'ticket' : 'tickets'}`;
}

interface BookingCardProps {
  booking: BookingHistoryEntry;
  now: number;
  onAction: (booking: BookingHistoryEntry, action: BookingAction) => void;
}

function BookingCard({ booking, now, onAction }: BookingCardProps) {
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
          <p className="font-semibold">{ticketCount(booking.tickets)} · {formatPrice(booking.totalPrice)}</p>
          {booking.releasedTickets && <p className="text-xs text-muted">{ticketCount(booking.releasedTickets)} released</p>}
          <p className="text-xs text-muted">Booked <time dateTime={booking.bookedAt}>{formatEventDate(booking.bookedAt)}</time></p>
        </div>
        {canCancelBooking(booking, now) && (
          <div className="flex flex-wrap gap-2">
            {booking.tickets > 1 && (
              <button type="button" onClick={() => onAction(booking, 'release')} className="button-secondary text-sm"
                aria-label={`Release tickets for ${event.name}`}>
                Release tickets
              </button>
            )}
            <button type="button" onClick={() => onAction(booking, 'cancel')} className="button-secondary text-sm text-danger"
              aria-label={`Cancel booking for ${event.name}`}>
              Cancel booking
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

interface ManageBookingDialogProps extends ProtectedPageProps {
  booking: BookingHistoryEntry;
  action: BookingAction;
  now: number;
  onDismiss: () => void;
  onComplete: (message: string) => void;
  onBookingChanged: () => void;
}

function ManageBookingDialog({ booking, action, now, token, onDismiss, onComplete, onBookingChanged, onSessionExpired }: ManageBookingDialogProps) {
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [quantity, setQuantity] = useState('1');
  const release = action === 'release';
  const tickets = Number(quantity);
  const validRelease = Number.isSafeInteger(tickets) && tickets >= 1 && tickets < booking.tickets;
  const remaining = booking.tickets - tickets;
  const eligible = canCancelBooking(booking, now) && !unavailable;

  async function confirm() {
    if (submitting.current || !eligible || (release && !validRelease)) return;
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
      const result = await requestJson<BookingReceipt>(`/api/bookings/${encodeURIComponent(booking.id)}/${action}`, {
        method: 'POST', token, body: release ? { tickets, expectedTickets: booking.tickets } : undefined,
      });
      onComplete(release ? `Released ${ticketCount(tickets)}. You still hold ${ticketCount(result.booking.tickets)}.`
        : 'Booking cancelled. Seats returned to the event.');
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
    <ActionDialog title={release ? 'Release tickets' : 'Cancel booking'} busy={busy} onDismiss={onDismiss}>
      <div className="grid gap-5">
        {release ? (
          <>
            <p className="text-muted">You hold {ticketCount(booking.tickets)} for <strong className="text-ink">{booking.event.name}</strong>.</p>
            <label className="grid gap-2 text-sm font-semibold">
              Tickets to release
              <input type="number" inputMode="numeric" min="1" max={booking.tickets - 1} step="1" required className="field"
                value={quantity} disabled={busy || !eligible} onChange={(input) => setQuantity(input.target.value)} />
            </label>
            <p role="status" className="rounded-xl bg-mist px-4 py-3 text-sm font-semibold">
              {validRelease ? `You’ll keep ${ticketCount(remaining)} · ${formatPrice(booking.totalPrice / booking.tickets * remaining)} at your original price.`
                : `Enter a number from 1 to ${booking.tickets - 1}.`}
            </p>
          </>
        ) : (
          <p className="text-muted">Cancel {ticketCount(booking.tickets)} for <strong className="text-ink">{booking.event.name}</strong>?</p>
        )}
        {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-danger">{error}</p>}
        {!eligible && !error && <p role="status" className="text-sm text-muted">This booking can no longer be cancelled.</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="button-secondary" disabled={busy} onClick={onDismiss}>Keep booking</button>
          <button type="button" className="button-danger" disabled={busy || !eligible || (release && !validRelease)} onClick={confirm}>
            {busy ? 'Updating…' : release ? 'Confirm release' : 'Confirm cancellation'}
          </button>
        </div>
      </div>
    </ActionDialog>
  );
}

export function BookingsPage({ token, onSessionExpired }: ProtectedPageProps) {
  const { state, reload } = useApiResource<{ bookings: BookingHistoryEntry[] }>('/api/bookings/me', { token, onSessionExpired });
  const [selected, setSelected] = useState<{ booking: BookingHistoryEntry; action: BookingAction } | null>(null);
  const [notice, setNotice] = useState('');
  const bookings = state.status === 'ready' ? state.data.bookings : noBookings;
  const deadlines = useMemo(() => [
    ...bookings.filter(({ status }) => status === 'confirmed').map(({ event }) => event.startsAt),
    ...(selected ? [selected.booking.event.startsAt] : []),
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
          {bookings.map((booking) => <BookingCard key={booking.id} booking={booking} now={now}
            onAction={(booking, action) => setSelected({ booking, action })} />)}
        </div>
      ) : (
        <div className="grid justify-items-center gap-3 rounded-[1.6rem] border border-line bg-white p-12 text-center">
          <Ticket size={33} className="text-brand" aria-hidden="true" />
          <p className="font-display text-2xl font-bold">No bookings yet</p>
          <Link to="/events" className="button-primary mt-2">Explore events</Link>
        </div>
      ))}
      {selected && (
        <ManageBookingDialog {...selected} now={now} token={token} onSessionExpired={onSessionExpired}
          onDismiss={() => setSelected(null)} onBookingChanged={reload} onComplete={(message) => {
            setSelected(null);
            setNotice(message);
            reload();
          }} />
      )}
    </main>
  );
}
