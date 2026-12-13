import { readEventCategory } from '../../shared/event-categories.ts';
import type { EventSummary } from './api';

type EventDraft = Omit<EventSummary, 'id' | 'seatsAvailable'> & { seatsAvailable?: number };
type EventFormResult = { value: EventDraft } | { error: string };

export const ticketPriceStep = 100;

export function localDateTimeValue(timestamp: string): string {
  const date = new Date(timestamp);
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localTime.toISOString().slice(0, 16);
}

export function readSeatCount(value: string, minimum: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= minimum ? count : null;
}

function readTicketPriceCents(value: string): number | null {
  const price = Number(value);
  const cents = Math.round(price * 100);
  return value && price >= 0 && Number.isSafeInteger(cents) && cents / 100 === price ? cents : null;
}

export function stepTicketPrice(value: string, direction: 1 | -1): string {
  const cents = readTicketPriceCents(value || '0');
  if (cents === null) return value;

  // Adjust whole cents so the step keeps the manually entered decimal amount.
  const nextCents = Math.max(0, cents + direction * ticketPriceStep * 100);
  const nextPrice = String(nextCents / 100);
  return readTicketPriceCents(nextPrice) === nextCents ? nextPrice : value;
}

export function readEventForm(form: FormData, previous?: Pick<EventSummary, 'startsAt' | 'category'>): EventFormResult {
  const text = (field: string) => String(form.get(field) ?? '').trim();
  const code = text('code');
  const name = text('name');
  const venue = text('venue');
  if (!code || !name || !venue) return { error: 'Fill in the event code, name, and venue.' };
  const category = readEventCategory(text('category'), previous?.category);
  if (!category) return { error: 'Choose a predefined event category or Other.' };

  const localStart = text('startsAt');
  const date = new Date(localStart);
  if (!Number.isFinite(date.getTime()) || localDateTimeValue(date.toISOString()) !== localStart) {
    return { error: 'Choose a valid local start date and time.' };
  }
  // Keep the stored timestamp precision when the displayed local time stays the same.
  const startsAt = previous && localDateTimeValue(previous.startsAt) === localStart ? previous.startsAt : date.toISOString();

  const priceCents = readTicketPriceCents(text('ticketPrice'));
  if (priceCents === null) {
    return { error: 'Enter a nonnegative ticket price with up to two decimal places.' };
  }

  const value = { code, name, venue, category, startsAt, ticketPrice: priceCents / 100 };
  if (previous) return { value };

  const seatsAvailable = readSeatCount(text('seatsAvailable'), 0);
  if (seatsAvailable === null) return { error: 'Enter a nonnegative whole number of available seats.' };
  return { value: { ...value, seatsAvailable } };
}
