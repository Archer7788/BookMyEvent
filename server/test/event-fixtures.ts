import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { issueTestAccessToken, postJson, seedTestUser, testUsers, withTestServer, type TestServer } from './test-server.ts';

export const eventsPath = '/api/events';
export function eventPath(id: string): string {
  return `${eventsPath}/${encodeURIComponent(id)}`;
}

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

interface EventTestServer extends TestServer {
  adminToken: string;
  memberToken: string;
}

export function withEventUsers(
  context: TestContext,
  run: (testServer: EventTestServer) => Promise<void>,
): Promise<void> {
  return withTestServer(context, async (testServer) => {
    const { admin, member } = testUsers;
    seedTestUser(testServer.database, admin);
    seedTestUser(testServer.database, member);
    const [adminToken, memberToken] = await Promise.all([
      issueTestAccessToken(admin.id),
      issueTestAccessToken(member.id),
    ]);
    await run({ ...testServer, adminToken, memberToken });
  });
}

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
