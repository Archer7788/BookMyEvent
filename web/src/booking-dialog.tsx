import { useRef, useState, type FormEvent } from 'react';
import { Minus, Plus, Ticket } from 'lucide-react';
import { maxTicketsPerAccountPerEvent, ticketLimitMessage } from '../../shared/booking-limits.ts';
import { ApiError, requestJson, type EventSummary, type BookingReceipt } from './api';
import { ActionDialog } from './action-dialog';
import { eventImage } from './event-art';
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

  const maximum = Math.min(event.seatsAvailable, maxTicketsPerAccountPerEvent);
  const locked = busy || blocked || !available;

  function changeQuantity(value: string) {
    setQuantity(value);
    setError('');
  }

  function stepQuantity(delta: number) {
    const next = Math.trunc(Number(quantity)) + delta;
    changeQuantity(String(Math.min(maximum, Math.max(1, next))));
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
    <ActionDialog title="Book tickets" busy={busy} onDismiss={onDismiss}>
      <form onSubmit={confirm} aria-busy={busy} className="flex flex-col gap-5">
        <div className="flex items-center gap-4 border-b border-line pb-5">
          <img src={eventImage(event)} alt="" className="size-20 rounded-xl object-cover" />
          <div className="min-w-0">
            <p className="text-lg leading-tight font-bold tracking-tight wrap-anywhere">{event.name}</p>
            <p className="mt-1 text-sm text-muted">{formatEventDate(event.startsAt)}</p>
            <p className="text-sm wrap-anywhere text-muted">{event.venue}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <label htmlFor="tickets" className="font-bold">Number of tickets</label>
            <p className="text-sm text-muted">{reviewedPrice ? formatPrice(reviewedPrice) + ' per ticket' : 'Free admission'}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="button-secondary size-11 p-0" aria-label="Remove one ticket"
              disabled={locked || Number(quantity) <= 1} onClick={() => stepQuantity(-1)}>
              <Minus size={17} />
            </button>
            <input id="tickets" name="tickets" type="number" inputMode="numeric" min="1" max={maximum} step="1" required
              aria-invalid={quantityExceedsLimit || undefined} aria-describedby={message ? 'booking-error' : undefined}
              className="field ticket-price-input w-14 px-1 text-center font-bold" value={quantity}
              onChange={e => changeQuantity(e.target.value)} disabled={locked} />
            <button type="button" className="button-secondary size-11 p-0" aria-label="Add one ticket"
              disabled={locked || Number(quantity) >= maximum} onClick={() => stepQuantity(1)}>
              <Plus size={17} />
            </button>
          </div>
        </div>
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
    </ActionDialog>
  );
}
