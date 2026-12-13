import type { EventSummary } from './api';

export const eventFilterNames = ['name', 'venue', 'category', 'from', 'to', 'minPrice', 'maxPrice'] as const;

function dateBoundary(value: string, endOfDay: boolean): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;

  // Search the full local day shown by the date picker.
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
  const [year, month, day] = value.split('-').map(Number);
  if (date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) return value;
  return date.toISOString();
}

export function eventSearchPath(filters: URLSearchParams): string {
  const query = new URLSearchParams();
  for (const name of eventFilterNames) {
    const value = filters.get(name)?.trim();
    if (!value) continue;
    query.set(name, name === 'from' || name === 'to' ? dateBoundary(value, name === 'to') : value);
  }
  return query.size ? `/api/events/search?${query}` : '/api/events';
}

export function bookingAvailability(event: Pick<EventSummary, 'startsAt' | 'seatsAvailable'>, now: number) {
  if (Date.parse(event.startsAt) <= now) return 'started';
  return event.seatsAvailable === 0 ? 'sold-out' : 'available';
}

export function readTicketQuantity(value: string, available: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= available ? quantity : null;
}
