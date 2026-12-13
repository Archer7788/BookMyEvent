import { maxTicketsPerAccountPerEvent } from '../../shared/booking-limits.ts';
import type { EventSummary } from './api';

export const eventFilterNames = ['name', 'venue', 'category', 'from', 'to', 'minPrice', 'maxPrice', 'groupSize', 'maxTotal'] as const;

function dateBoundary(value: string, endOfDay: boolean): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;

  // Search the full local day shown by the date picker.
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
  const [year, month, day] = value.split('-').map(Number);
  if (date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) return value;
  return date.toISOString();
}

function priceQueryValue(value: string): string {
  if (/^\d+(?:\.\d{1,2})?$/.test(value)) return value;
  if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return value;

  // Number inputs also accept values that must be converted before sending them to the API.
  const amount = Number(value);
  const cents = Math.round(amount * 100);
  if (amount < 0 || !Number.isSafeInteger(cents) || cents / 100 !== amount) return value;
  return amount.toFixed(2);
}

export function eventSearchPath(filters: URLSearchParams): string {
  const query = new URLSearchParams();
  for (const name of eventFilterNames) {
    const value = filters.get(name)?.trim();
    if (!value) continue;
    if (name === 'from' || name === 'to') {
      query.set(name, dateBoundary(value, name === 'to'));
    } else {
      query.set(name, name === 'minPrice' || name === 'maxPrice' || name === 'maxTotal' ? priceQueryValue(value) : value);
    }
  }
  return query.size ? `/api/events/search?${query}` : '/api/events';
}

export function groupSizeForSearch(filters: URLSearchParams): number | null {
  const size = filters.get('groupSize')?.trim();
  if (!size) return filters.get('maxTotal')?.trim() ? 1 : null;
  const quantity = Number(size);
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= maxTicketsPerAccountPerEvent ? quantity : null;
}

export function bookingAvailability(event: Pick<EventSummary, 'startsAt' | 'seatsAvailable'>, now: number) {
  if (Date.parse(event.startsAt) <= now) return 'started';
  return event.seatsAvailable === 0 ? 'sold-out' : 'available';
}

export function readTicketQuantity(value: string, available: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= Math.min(available, maxTicketsPerAccountPerEvent)
    ? quantity
    : null;
}

export function featuredEvents<T extends Pick<EventSummary, 'code' | 'startsAt' | 'seatsAvailable'>>(events: T[], now: number): T[] {
  const available = events.filter(event => bookingAvailability(event, now) === 'available');
  const spotlight = available.find(event => event.code === 'DEMO-INDIE');
  if (!spotlight) return available.slice(0, 3);
  return [spotlight, ...available.filter(event => event !== spotlight).slice(0, 2)];
}
