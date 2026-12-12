import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTestEvent, eventsPath } from './event-fixtures.ts';
import { getWithToken, issueTestAccessToken, seedTestUser, testUsers, withTestServer } from './test-server.ts';

const { admin, member } = testUsers;
const hourInMilliseconds = 60 * 60 * 1000;

test('lists upcoming events soonest first, including events with no seats available', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    seedTestUser(database, admin);
    seedTestUser(database, member);
    const adminToken = await issueTestAccessToken(admin.id);
    const memberToken = await issueTestAccessToken(member.id);
    const now = Date.now();

    const laterEvent = await createTestEvent(origin, adminToken, {
      code: 'LATER-CONCERT',
      startsAt: new Date(now + 2 * hourInMilliseconds).toISOString(),
    });
    await createTestEvent(origin, adminToken, {
      code: 'PAST-CONCERT',
      startsAt: new Date(now - hourInMilliseconds).toISOString(),
    });
    const soldOutEvent = await createTestEvent(origin, adminToken, {
      code: 'SOLD-OUT-CONCERT',
      startsAt: new Date(now + hourInMilliseconds).toISOString(),
      seatsAvailable: 0,
    });

    const response = await getWithToken(origin, eventsPath, memberToken);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { events: [soldOutEvent, laterEvent] });
  });
});

test('requires authentication to list upcoming events', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    const response = await fetch(new URL(eventsPath, origin));
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, 'UNAUTHORIZED');
  });
});

test('returns an empty list when all events have started', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    seedTestUser(database, admin);
    const adminToken = await issueTestAccessToken(admin.id);
    await createTestEvent(origin, adminToken, {
      code: 'PAST-CONCERT',
      startsAt: new Date(Date.now() - hourInMilliseconds).toISOString(),
    });

    const response = await getWithToken(origin, eventsPath, adminToken);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { events: [] });
  });
});
