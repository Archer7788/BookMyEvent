import assert from 'node:assert/strict';
import { postJson } from './test-server.ts';

export const eventsPath = '/api/events';
export const eventInput = {
  code: 'SUMMER-CONCERT-2035',
  name: 'Summer Concert',
  venue: 'City Hall',
  category: 'concert',
  startsAt: '2035-08-18T19:30:00+05:30',
  ticketPrice: 29.95,
  seatsAvailable: 120,
};

type CreatedEvent = typeof eventInput & { id: string };

export async function createTestEvent(
  origin: URL,
  adminToken: string,
  overrides: Partial<typeof eventInput>,
): Promise<CreatedEvent> {
  const response = await postJson(origin, eventsPath, { ...eventInput, ...overrides }, adminToken);
  assert.equal(response.status, 201);
  const { event } = await response.json();
  return event;
}
