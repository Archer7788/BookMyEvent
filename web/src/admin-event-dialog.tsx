import { useId, useRef, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { eventCategories, readEventCategory } from '../../shared/event-categories.ts';
import { ActionDialog } from './action-dialog';
import { localDateTimeValue, readEventForm, readSeatCount, stepTicketPrice, ticketPriceStep } from './admin-event-form';
import { ApiError, requestErrorMessage, requestJson, type EventSummary } from './api';
import type { ProtectedPageProps } from './use-api-resource';

export type AdminEventAction = { kind: 'create' } | { kind: 'edit' | 'delete' | 'seats'; event: EventSummary };

interface AdminEventDialogProps extends ProtectedPageProps {
  action: AdminEventAction;
  onDismiss: () => void;
  onComplete: (message: string) => void;
}

const actionTitles = { create: 'Add event', edit: 'Edit event', delete: 'Delete event', seats: 'Add seats' };

function EventFields({ event }: { event?: EventSummary }) {
  const priceId = useId();
  const [ticketPrice, setTicketPrice] = useState(event?.ticketPrice.toString() ?? '');
  const predefinedCategory = readEventCategory(event?.category);
  const legacyCategory = predefinedCategory ? undefined : event?.category;

  function stepPrice(direction: 1 | -1) {
    setTicketPrice((price) => stepTicketPrice(price, direction));
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
        Event code
        <input name="code" required maxLength={60} className="field" defaultValue={event?.code} />
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
        Event name
        <input name="name" required maxLength={160} className="field" defaultValue={event?.name} />
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
        Venue
        <input name="venue" required maxLength={160} className="field" defaultValue={event?.venue} />
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
        Category
        <select name="category" required className="field" defaultValue={predefinedCategory ?? legacyCategory ?? ''}>
          <option value="" disabled>Choose a category</option>
          {legacyCategory && <option value={legacyCategory}>{legacyCategory} (existing category)</option>}
          {eventCategories.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold sm:col-span-2">
        Start date and time
        <input name="startsAt" type="datetime-local" required className="field min-w-0"
          defaultValue={event ? localDateTimeValue(event.startsAt) : undefined} />
      </label>
      <div className="grid min-w-0 gap-1.5 text-sm font-semibold">
        <label htmlFor={priceId}>Ticket price (₹)</label>
        <div className="relative">
          <input id={priceId} name="ticketPrice" type="number" inputMode="decimal" min="0" step="0.01" required
            className="field ticket-price-input pr-12" value={ticketPrice} onChange={(input) => setTicketPrice(input.target.value)}
            onKeyDown={(input) => {
              if (input.key !== 'ArrowUp' && input.key !== 'ArrowDown') return;
              input.preventDefault();
              stepPrice(input.key === 'ArrowUp' ? 1 : -1);
            }} />
          <div className="absolute inset-y-1 right-1 flex w-9 flex-col divide-y divide-line rounded-lg border border-line bg-white">
            <button type="button" aria-label={`Increase ticket price by ₹${ticketPriceStep}`} onClick={() => stepPrice(1)}
              className="grid flex-1 cursor-pointer place-items-center rounded-t-lg text-muted hover:bg-mist hover:text-brand">
              <ChevronUp size={16} aria-hidden="true" />
            </button>
            <button type="button" aria-label={`Decrease ticket price by ₹${ticketPriceStep}`} onClick={() => stepPrice(-1)}
              className="grid flex-1 cursor-pointer place-items-center rounded-b-lg text-muted hover:bg-mist hover:text-brand">
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      {!event && (
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
          Available seats
          <input name="seatsAvailable" type="number" min="0" step="1" required className="field" />
        </label>
      )}
    </div>
  );
}

type AdminRequest = { path: string; method: string; body?: object; message: string } | { error: string };

function prepareRequest(action: AdminEventAction, fields: FormData): AdminRequest {
  const path = action.kind === 'create' ? '/api/events' : `/api/events/${encodeURIComponent(action.event.id)}`;
  if (action.kind === 'delete') return { path, method: 'DELETE', message: 'Event deleted.' };
  if (action.kind === 'seats') {
    const seats = readSeatCount(String(fields.get('seats') ?? ''), 1);
    if (seats === null) return { error: 'Enter a whole number of seats of at least one.' };
    return { path: `${path}/add-seats`, method: 'POST', body: { seats }, message: 'Seats added.' };
  }

  const event = readEventForm(fields, action.kind === 'edit' ? action.event : undefined);
  if ('error' in event) return { error: event.error };
  return {
    path, method: action.kind === 'create' ? 'POST' : 'PUT', body: event.value,
    message: action.kind === 'create' ? 'Event added.' : 'Event updated.',
  };
}

export function AdminEventDialog({ action, token, onDismiss, onComplete, onSessionExpired }: AdminEventDialogProps) {
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const destructive = action.kind === 'delete';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const request = prepareRequest(action, new FormData(event.currentTarget));
    if ('error' in request) {
      setError(request.error);
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await requestJson(request.path, { token, method: request.method, body: request.body });
      onComplete(request.message);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setError(requestErrorMessage(failure));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <ActionDialog title={actionTitles[action.kind]} busy={busy} onDismiss={onDismiss}>
      <form onSubmit={submit} aria-busy={busy} className="grid gap-5">
        {(action.kind === 'create' || action.kind === 'edit') && <EventFields event={action.kind === 'edit' ? action.event : undefined} />}
        {action.kind === 'seats' && (
          <>
            <p className="text-muted">{action.event.name} · {action.event.seatsAvailable} seats available</p>
            <label className="grid gap-2 text-sm font-semibold">
              Seats to add
              <input name="seats" className="field" type="number" min="1" step="1" required />
            </label>
          </>
        )}
        {action.kind === 'delete' && <p className="text-muted">Remove <strong className="text-ink">{action.event.name}</strong> from the event catalog?</p>}
        {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-danger">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="button-secondary" onClick={onDismiss} disabled={busy}>Back</button>
          <button type="submit" className={destructive ? 'button-danger' : 'button-primary'} disabled={busy}>
            {busy ? 'Saving…' : action.kind === 'edit' ? 'Save changes' : actionTitles[action.kind]}
          </button>
        </div>
      </form>
    </ActionDialog>
  );
}
