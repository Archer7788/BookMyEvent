import { readEventCategory } from '../../../shared/event-categories.ts';
import { maxTicketsPerAccountPerEvent } from '../../../shared/booking-limits.ts';

export type EventDetails = {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPriceCents: number;
  seatsAvailable: number;
};

type EventInputResult = { value: EventDetails } | { error: string };

type EventSearchFilters = {
  name: string | null;
  venue: string | null;
  category: string | null;
  from: string | null;
  to: string | null;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  groupSize: number | null;
  maxGroupUnitPriceCents: number | null;
};

type EventSearchResult = { value: EventSearchFilters } | { error: string };

const timestampWithOffset = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
const searchFields = ['name', 'venue', 'category', 'from', 'to', 'minPrice', 'maxPrice', 'groupSize', 'maxTotal'] as const;

function readText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= maxLength ? trimmed : null;
}

function readTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = timestampWithOffset.exec(value);
  if (!match) return null;

  const calendarDate = match[1];
  const day = new Date(`${calendarDate}T00:00:00Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== calendarDate) return null;

  const startsAt = new Date(value);
  if (!Number.isFinite(startsAt.getTime())) return null;

  const utc = startsAt.toISOString();
  return utc.length === 24 ? utc : null;
}

export function readPriceCents(value: unknown): number | null {
  if (typeof value !== 'number' || value < 0) return null;
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) && cents / 100 === value ? cents : null;
}

export function readEventInput(body: unknown, previousCategory?: string): EventInputResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { error: 'Provide the event details as a JSON object.' };
  }

  const fields = body as Record<string, unknown>;
  const code = readText(fields.code, 60);
  const name = readText(fields.name, 160);
  const venue = readText(fields.venue, 160);
  if (!code || !name || !venue) {
    return { error: 'Provide a code of up to 60 characters and a name and venue of up to 160 characters.' };
  }
  const category = readEventCategory(fields.category, previousCategory);
  if (!category) return { error: 'Choose a predefined event category or Other.' };

  const startsAt = readTimestamp(fields.startsAt);
  if (!startsAt) return { error: 'Provide a valid ISO 8601 start date and time with a time zone offset.' };

  const ticketPriceCents = readPriceCents(fields.ticketPrice);
  if (ticketPriceCents === null) return { error: 'Provide a nonnegative ticket price with up to two decimal places.' };

  const seatsAvailable = fields.seatsAvailable;
  if (typeof seatsAvailable !== 'number' || !Number.isSafeInteger(seatsAvailable) || seatsAvailable < 0) {
    return { error: 'Provide a nonnegative whole number of available seats.' };
  }

  return { value: { code, name, venue, category, startsAt, ticketPriceCents, seatsAvailable } };
}

function readDateFilter(value: string | undefined, timeOfDay: string): string | null {
  if (value === undefined) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return readTimestamp(dateOnly ? `${value}T${timeOfDay}Z` : value);
}

function readPriceFilter(value: string | undefined): number | null {
  if (value === undefined || !/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  return readPriceCents(Number(value));
}

export function readEventSearch(query: Record<string, unknown>): EventSearchResult {
  const filters: Partial<Record<(typeof searchFields)[number], string>> = {};
  for (const field of searchFields) {
    const value = query[field];
    if (value === undefined) continue;
    if (typeof value !== 'string') return { error: `Provide at most one value for ${field}.` };

    const trimmed = value.trim();
    if (trimmed) filters[field] = trimmed;
  }

  const from = readDateFilter(filters.from, '00:00:00.000');
  const to = readDateFilter(filters.to, '23:59:59.999');
  if ((filters.from && !from) || (filters.to && !to)) {
    return { error: 'Enter valid dates or ISO 8601 timestamps for from and to.' };
  }
  if (from && to && from > to) return { error: 'The from date must be on or before the to date.' };

  const minPriceCents = readPriceFilter(filters.minPrice);
  const maxPriceCents = readPriceFilter(filters.maxPrice);
  if ((filters.minPrice && minPriceCents === null) || (filters.maxPrice && maxPriceCents === null)) {
    return { error: 'Enter nonnegative prices with up to two decimal places.' };
  }
  if (minPriceCents !== null && maxPriceCents !== null && minPriceCents > maxPriceCents) {
    return { error: 'The minimum price cannot exceed the maximum price.' };
  }

  const maxTotalCents = readPriceFilter(filters.maxTotal);
  if (filters.maxTotal && maxTotalCents === null) {
    return { error: 'Enter a nonnegative group budget with up to two decimal places.' };
  }
  const groupSize = filters.groupSize ? Number(filters.groupSize) : maxTotalCents === null ? null : 1;
  if (groupSize !== null && (!Number.isInteger(groupSize) || groupSize < 1 || groupSize > maxTicketsPerAccountPerEvent)) {
    return { error: `Enter a group size from 1 to ${maxTicketsPerAccountPerEvent} tickets.` };
  }
  // Compare integer cents per ticket without multiplying a potentially large price in SQLite.
  const maxGroupUnitPriceCents = groupSize === null ? null : Math.floor((maxTotalCents ?? Number.MAX_SAFE_INTEGER) / groupSize);

  return {
    value: {
      name: filters.name ?? null,
      venue: filters.venue ?? null,
      category: filters.category ?? null,
      from,
      to,
      minPriceCents,
      maxPriceCents,
      groupSize,
      maxGroupUnitPriceCents,
    },
  };
}
