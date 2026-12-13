import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Ticket, X } from 'lucide-react';
import { maxTicketsPerAccountPerEvent, ticketLimitMessage } from '../../shared/booking-limits.ts';
import { ApiError, requestJson, type EventSummary, type BookingReceipt } from './api';
import { bookingAvailability, readTicketQuantity } from './event-discovery';
import { formatEventDate, formatPrice } from './format';

interface BookingDialogProps {
  event: EventSummary;
  initialTickets: number;
  token: string;
  now: number;
  onDismiss: () => void;
  onBooked: (receipt: BookingReceipt) => void;
  onAvailabilityChanged: () => void;
  onSessionExpired: () => void;
}

export function BookingDialog({ event, initialTickets, token, now, onDismiss, onBooked, onAvailabilityChanged, onSessionExpired }: BookingDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [quantity, setQuantity] = useState(String(initialTickets));
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState('');
  const [priceChange, setPriceChange] = useState<{ previous: number; current: number } | null>(null);
  const reviewedPrice = priceChange?.current ?? event.ticketPrice;
  const tickets = readTicketQuantity(quantity, event.seatsAvailable);
  const quantityExceedsLimit = Number(quantity) > maxTicketsPerAccountPerEvent;
  const message = quantityExceedsLimit ? ticketLimitMessage : error;
  const available = bookingAvailability(event, now) === 'available';

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  function dismiss() {
    if (submitting.current) return;
    dialog.current?.close();
    onDismiss();
  }

  async function confirm(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    if (submitting.current || blocked || tickets === null) return;
    if (bookingAvailability(event, Date.now()) !== 'available') {
      setError('This event is no longer available to book.');
      setBlocked(true);
      onAvailabilityChanged();
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const receipt = await requestJson<BookingReceipt>(`/api/events/${encodeURIComponent(event.id)}/book`, {
        method: 'POST', token, body: { tickets, expectedTicketPrice: reviewedPrice },
      });
      dialog.current?.close();
      onBooked(receipt);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        onSessionExpired();
        return;
      }
      if (failure instanceof ApiError && failure.code === 'PRICE_CHANGED') {
        const current = failure.details?.currentTicketPrice;
        if (typeof current === 'number' && Number.isFinite(current) && current >= 0) {
          setPriceChange({ previous: reviewedPrice, current });
          onAvailabilityChanged();
          return;
        }
      }
      if (failure instanceof ApiError && failure.status < 500) {
        setError(failure.message);
        if (failure.code !== 'TICKET_LIMIT_EXCEEDED' && (failure.status === 409 || failure.status === 404)) {
          setBlocked(true);
          onAvailabilityChanged();
        }
      } else {
        setBlocked(true);
        setError('Booking could not be confirmed. Check your booking history before trying again.');
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="booking-title"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[1.6rem] border border-line bg-white p-0 text-ink shadow-xl backdrop:bg-ink/55"
    >
      <form onSubmit={confirm} aria-busy={busy} className="flex flex-col gap-5 p-6 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="booking-title" className="font-display text-2xl font-bold">Book tickets</h2>
            <p className="mt-2 font-semibold wrap-break-word">{event.name}</p>
            <p className="text-sm text-muted">{formatEventDate(event.startsAt)}</p>
          </div>
          <button type="button" aria-label="Close booking" onClick={dismiss} disabled={busy} className="button-secondary px-3">
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        <label className="grid gap-2 text-sm font-semibold">
          Number of tickets
          <input name="tickets" type="number" inputMode="numeric" min="1"
            max={Math.min(event.seatsAvailable, maxTicketsPerAccountPerEvent)} step="1" required
            aria-invalid={quantityExceedsLimit || undefined} aria-describedby={message ? 'booking-error' : undefined}
            className="field" value={quantity} onChange={(event) => {
              setQuantity(event.target.value);
              setError('');
            }} disabled={busy || blocked || !available} />
        </label>
        {priceChange && (
          <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            {tickets === null ? 'The ticket price changed.'
              : `The total changed from ${formatPrice(priceChange.previous * tickets)} to ${formatPrice(reviewedPrice * tickets)}.`}{' '}
            Review the new total before booking.
          </p>
        )}
        <div className="flex justify-between gap-3 rounded-xl bg-mist px-4 py-3 font-semibold">
          <span>{priceChange ? 'New total' : 'Estimated total'}</span>
          <span>{tickets === null ? '—' : formatPrice(reviewedPrice * tickets)}</span>
        </div>
        {message && <p id="booking-error" role="alert" className="text-sm font-semibold text-danger">{message}</p>}
        {!available && !message && <p role="status" className="text-sm font-semibold text-muted">This event is no longer available to book.</p>}
        <button type="submit" className="button-primary" disabled={busy || blocked || !available || tickets === null}>
          <Ticket size={18} aria-hidden="true" /> {busy ? 'Booking…' : priceChange ? 'Confirm new total' : 'Confirm booking'}
        </button>
      </form>
    </dialog>
  );
}
