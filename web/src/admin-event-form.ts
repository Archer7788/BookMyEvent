import { readEventCategory } from '../../shared/event-categories.ts';
import type { EventSummary } from './api';

type EventDraft = Omit<EventSummary, 'id' | 'seatsAvailable'> & { seatsAvailable?: number };
type EventFormResult = { value: EventDraft } | { error: string };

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

  const price = text('ticketPrice');
  const ticketPrice = Number(price);
  const cents = Math.round(ticketPrice * 100);
  if (!price || ticketPrice < 0 || !Number.isSafeInteger(cents) || cents / 100 !== ticketPrice) {
    return { error: 'Enter a nonnegative ticket price with up to two decimal places.' };
  }

  const value = { code, name, venue, category, startsAt, ticketPrice };
  if (previous) return { value };

  const seatsAvailable = readSeatCount(text('seatsAvailable'), 0);
  if (seatsAvailable === null) return { error: 'Enter a nonnegative whole number of available seats.' };
  return { value: { ...value, seatsAvailable } };
}
