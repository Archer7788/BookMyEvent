import type { EventDetails } from './validation.ts';

export type EventRecord = EventDetails & { id: string };

export const eventColumns = `id, code, name, venue, category, starts_at AS startsAt,
                             ticket_price_cents AS ticketPriceCents, seats_available AS seatsAvailable`;

export function serializeEvent({ ticketPriceCents, ...event }: EventRecord) {
  return { ...event, ticketPrice: ticketPriceCents / 100 };
}
