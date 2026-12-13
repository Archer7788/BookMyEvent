import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventInput, eventsPath } from './event-fixtures.ts';
import { issueTestAccessToken as issueToken, postJson, seedTestUser, testUsers, withTestServer } from './test-server.ts';

const { admin, member } = testUsers;

async function assertDuplicateCode(response: Response): Promise<void> {
  assert.equal(response.status, 409);
  const { error } = await response.json();
  assert.equal(error.code, 'EVENT_CODE_ALREADY_EXISTS');
  assert.match(error.message, /event code/i);
}

test('allows an admin to create an event and persists its details in SQLite', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    seedTestUser(database, admin);
    const response = await postJson(origin, eventsPath, eventInput, await issueToken(admin.id));

    assert.equal(response.status, 201);
    const { event } = await response.json();
    assert.ok(typeof event.id === 'string' && event.id.length > 0);
    const expectedEvent = { id: event.id, ...eventInput, startsAt: '2035-08-18T14:00:00.000Z' };
    assert.deepEqual(event, expectedEvent);

    const storedEvent = database.prepare(`
      SELECT id, code, name, venue, category, starts_at AS startsAt,
             ticket_price_cents AS ticketPriceCents, seats_available AS seatsAvailable
      FROM events WHERE id = ?
    `).get(event.id);
    assert.ok(storedEvent);
    const { ticketPriceCents, ...storedDetails } = storedEvent;
    assert.equal(ticketPriceCents, 2995);
    assert.deepEqual({ ...storedDetails, ticketPrice: Number(ticketPriceCents) / 100 }, expectedEvent);
  });
});

test('rejects duplicate event codes and preserves the original event', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    seedTestUser(database, admin);
    const token = await issueToken(admin.id);
    const created = await postJson(origin, eventsPath, eventInput, token);
    assert.equal(created.status, 201);
    const { event } = await created.json();

    const duplicateCodes = [eventInput.code, ` ${eventInput.code.toLowerCase()} `];
    for (const code of duplicateCodes) {
      const duplicate = await postJson(origin, eventsPath, {
        ...eventInput,
        code,
        name: 'Different Concert',
        ticketPrice: 10,
        seatsAvailable: 15,
      }, token);
      await assertDuplicateCode(duplicate);
    }

    const savedEvents = database.prepare(`
      SELECT id, code, name, ticket_price_cents AS ticketPriceCents, seats_available AS seatsAvailable
      FROM events
    `).all();
    assert.deepEqual(savedEvents.map((row) => ({ ...row })), [{
      id: event.id,
      code: eventInput.code,
      name: eventInput.name,
      ticketPriceCents: 2995,
      seatsAvailable: eventInput.seatsAvailable,
    }]);
  });
});

test('creates only one event when concurrent requests use the same code', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    seedTestUser(database, admin);
    const token = await issueToken(admin.id);
    const responses = await Promise.all([
      postJson(origin, eventsPath, { ...eventInput, name: 'Summer Concert Matinee' }, token),
      postJson(origin, eventsPath, { ...eventInput, name: 'Summer Concert Evening' }, token),
    ]);

    assert.deepEqual(responses.map((response) => response.status).sort((a, b) => a - b), [201, 409]);
    const created = responses.find((response) => response.status === 201);
    const duplicate = responses.find((response) => response.status === 409);
    assert.ok(created && duplicate);

    await assertDuplicateCode(duplicate);
    const { event } = await created.json();
    const savedEvents = database.prepare('SELECT id, name FROM events').all();
    assert.deepEqual(savedEvents.map((row) => ({ ...row })), [{ id: event.id, name: event.name }]);
  });
});

test('requires a valid admin token before creating an event', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    seedTestUser(database, member);

    const unauthenticated = await postJson(origin, eventsPath, eventInput);
    assert.equal(unauthenticated.status, 401);
    assert.equal((await unauthenticated.json()).error.code, 'UNAUTHORIZED');

    const forbidden = await postJson(origin, eventsPath, eventInput, await issueToken(member.id));
    assert.equal(forbidden.status, 403);
    assert.equal((await forbidden.json()).error.code, 'FORBIDDEN');

    const result = database.prepare('SELECT COUNT(*) AS count FROM events').get();
    assert.equal(result?.count, 0);
  });
});

test('allows an event with free tickets and no seats available', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    seedTestUser(database, admin);
    const input = { ...eventInput, ticketPrice: 0, seatsAvailable: 0 };
    const response = await postJson(origin, eventsPath, input, await issueToken(admin.id));

    assert.equal(response.status, 201);
    const { event } = await response.json();
    assert.equal(event.ticketPrice, 0);
    assert.equal(event.seatsAvailable, 0);
  });
});

test('accepts the predefined categories and Other and rejects custom categories', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    seedTestUser(database, admin);
    const token = await issueToken(admin.id);
    for (const category of ['concert', 'conference', 'sports', 'theatre', 'festival', 'other']) {
      const response = await postJson(origin, eventsPath, {
        ...eventInput, code: `CATEGORY-${category}`, category: ` ${category.toUpperCase()} `,
      }, token);
      assert.equal(response.status, 201);
      assert.equal((await response.json()).event.category, category);
    }

    const rejected = await postJson(origin, eventsPath, { ...eventInput, category: 'Custom category' }, token);
    assert.equal(rejected.status, 400);
    assert.match((await rejected.json()).error.message, /category/i);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM events').get()?.count, 6);
  });
});

test('rejects invalid event details without creating a record', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    seedTestUser(database, admin);
    const token = await issueToken(admin.id);
    const invalidEvents = [
      { ...eventInput, code: '' },
      { ...eventInput, name: ' ' },
      { ...eventInput, venue: '' },
      { ...eventInput, category: '' },
      { ...eventInput, startsAt: 'not-a-date' },
      { ...eventInput, startsAt: '2035-08-18T19:30:00' },
      { ...eventInput, startsAt: '2035-02-30T19:30:00Z' },
      { ...eventInput, ticketPrice: -1 },
      { ...eventInput, ticketPrice: 1.234 },
      { ...eventInput, seatsAvailable: 1.5 },
      { ...eventInput, seatsAvailable: -1 },
    ];

    for (const invalidEvent of invalidEvents) {
      const response = await postJson(origin, eventsPath, invalidEvent, token);
      assert.equal(response.status, 400);
      const { error } = await response.json();
      assert.equal(error.code, 'INVALID_REQUEST');
      assert.ok(typeof error.message === 'string' && error.message.length > 0);
    }

    const result = database.prepare('SELECT COUNT(*) AS count FROM events').get();
    assert.equal(result?.count, 0);
  });
});
