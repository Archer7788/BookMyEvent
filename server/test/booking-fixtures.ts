import assert from 'node:assert/strict';
import type { DatabaseSync } from 'node:sqlite';
import { eventPath } from './event-fixtures.ts';
import { issueTestAccessToken, postJson, seedTestUser, testUsers } from './test-server.ts';

export const myBookingsPath = '/api/bookings/me';

export function bookPath(id: string): string {
  return `${eventPath(id)}/book`;
}

export function addSeatsPath(id: string): string {
  return `${eventPath(id)}/add-seats`;
}

export async function assertApiError(response: Response, status: number, code: string): Promise<void> {
  assert.equal(response.status, status);
  const { error } = await response.json();
  assert.equal(error.code, code);
  assert.ok(typeof error.message === 'string' && error.message.length > 0);
}

export function availableSeats(database: DatabaseSync, eventId: string): number {
  const event = database.prepare('SELECT seats_available FROM events WHERE id = ?').get(eventId);
  assert.ok(typeof event?.seats_available === 'number');
  return event.seats_available;
}

export function issueOtherMemberToken(database: DatabaseSync): Promise<string> {
  const otherMember = { ...testUsers.member, id: 'other-member-id', email: 'other-member@example.com' };
  seedTestUser(database, otherMember);
  return issueTestAccessToken(otherMember.id);
}

interface TestBooking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
}

export async function bookTestTickets(origin: URL, eventId: string, tickets: number, token: string): Promise<TestBooking> {
  const response = await postJson(origin, bookPath(eventId), { tickets }, token);
  assert.equal(response.status, 201);
  const { booking } = await response.json();
  return booking;
}

export function cancelTestBooking(origin: URL, id: string, token?: string): Promise<Response> {
  return fetch(new URL(`/api/bookings/${encodeURIComponent(id)}/cancel`, origin), {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}
