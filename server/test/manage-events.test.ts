import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTestEvent, eventPath, eventsPath, withEventUsers } from './event-fixtures.ts';
import { getWithToken, sendJson } from './test-server.ts';

function deleteEvent(origin: URL, path: string, token?: string): Promise<Response> {
  return fetch(new URL(path, origin), {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

test('lists past and upcoming events for admins and excludes deleted events', async (context) => {
  await withEventUsers(context, async ({ origin, adminToken, memberToken }) => {
    const now = Date.now();
    const past = await createTestEvent(origin, adminToken, {
      code: 'PAST-SHOW', startsAt: new Date(now - 86_400_000).toISOString(),
    });
    const upcoming = await createTestEvent(origin, adminToken, {
      code: 'UPCOMING-SHOW', startsAt: new Date(now + 86_400_000).toISOString(),
    });
    const deleted = await createTestEvent(origin, adminToken, { code: 'DELETED-SHOW' });
    assert.equal((await deleteEvent(origin, eventPath(deleted.id), adminToken)).status, 204);

    const path = `${eventsPath}/manage`;
    assert.equal((await fetch(new URL(path, origin))).status, 401);
    assert.equal((await getWithToken(origin, path, memberToken)).status, 403);
    const managed = await getWithToken(origin, path, adminToken);
    assert.equal(managed.status, 200);
    assert.deepEqual(await managed.json(), { events: [past, upcoming] });
    const publicList = await getWithToken(origin, eventsPath, memberToken);
    assert.deepEqual(await publicList.json(), { events: [upcoming] });
  });
});

test('lets an admin update event details while preserving the seat inventory', async (context) => {
  await withEventUsers(context, async ({ origin, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { code: 'CONCERT-UPDATE' });
    const updates = { code: 'CONCERT-RELOCATED', name: 'Evening Concert', venue: 'River Hall', ticketPrice: 31.25 };
    const response = await sendJson(origin, eventPath(event.id), 'PUT', { ...updates, seatsAvailable: 0 }, adminToken);
    const expected = { ...event, ...updates };

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { event: expected });
    const listed = await getWithToken(origin, eventsPath, memberToken);
    assert.deepEqual(await listed.json(), { events: [expected] });
  });
});

test('rejects invalid updates and case-insensitive duplicate event codes without changing either event', async (context) => {
  await withEventUsers(context, async ({ origin, adminToken, memberToken }) => {
    const first = await createTestEvent(origin, adminToken, { code: 'CONCERT-ONE' });
    const second = await createTestEvent(origin, adminToken, { code: 'CONCERT-TWO' });

    const invalid = await sendJson(origin, eventPath(first.id), 'PUT', { ticketPrice: -1 }, adminToken);
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).error.code, 'INVALID_REQUEST');

    const duplicate = await sendJson(origin, eventPath(first.id), 'PUT', {
      code: ' concert-two ', name: 'Name That Must Be Rejected',
    }, adminToken);
    assert.equal(duplicate.status, 409);
    const { error } = await duplicate.json();
    assert.equal(error.code, 'EVENT_CODE_ALREADY_EXISTS');
    assert.match(error.message, /event code/i);

    const listed = await getWithToken(origin, eventsPath, memberToken);
    const { events } = await listed.json();
    assert.equal(events.length, 2);
    assert.deepEqual(events.find((event: { id: string }) => event.id === first.id), first);
    assert.deepEqual(events.find((event: { id: string }) => event.id === second.id), second);
  });
});

test('preserves a legacy category during edits and only allows predefined replacements', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken }) => {
    const event = await createTestEvent(origin, adminToken, {});
    const path = eventPath(event.id);
    database.prepare('UPDATE events SET category = ? WHERE id = ?').run('Community meetup', event.id);

    const edit = await sendJson(origin, path, 'PUT', { name: 'Updated event' }, adminToken);
    assert.equal(edit.status, 200);
    assert.equal((await edit.json()).event.category, 'Community meetup');

    const rejected = await sendJson(origin, path, 'PUT', { category: 'Something new' }, adminToken);
    assert.equal(rejected.status, 400);
    assert.match((await rejected.json()).error.message, /category/i);

    const changed = await sendJson(origin, path, 'PUT', { category: 'Other' }, adminToken);
    assert.equal(changed.status, 200);
    assert.equal((await changed.json()).event.category, 'other');
  });
});

test('requires an admin for updates and deletions and reports missing events', async (context) => {
  await withEventUsers(context, async ({ origin, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { code: 'ADMIN-ONLY' });
    const path = eventPath(event.id);
    const missing = eventPath('missing-event');
    const cases = [
      [await sendJson(origin, path, 'PUT', { name: 'Changed' }), 401, 'UNAUTHORIZED'],
      [await deleteEvent(origin, path), 401, 'UNAUTHORIZED'],
      [await sendJson(origin, path, 'PUT', { name: 'Changed' }, memberToken), 403, 'FORBIDDEN'],
      [await deleteEvent(origin, path, memberToken), 403, 'FORBIDDEN'],
      [await sendJson(origin, missing, 'PUT', { name: 'Changed' }, adminToken), 404, 'EVENT_NOT_FOUND'],
      [await deleteEvent(origin, missing, adminToken), 404, 'EVENT_NOT_FOUND'],
    ] as const;

    for (const [response, status, code] of cases) {
      assert.equal(response.status, status);
      assert.equal((await response.json()).error.code, code);
    }

    const listed = await getWithToken(origin, eventsPath, memberToken);
    assert.deepEqual(await listed.json(), { events: [event] });
  });
});

test('returns a client error for an incorrectly encoded event ID', async (context) => {
  await withEventUsers(context, async ({ origin, adminToken }) => {
    const response = await deleteEvent(origin, `${eventsPath}/%`, adminToken);
    assert.equal(response.status, 400);
    const { error } = await response.json();
    assert.equal(error.code, 'INVALID_REQUEST');
    assert.match(error.message, /path/i);
  });
});

test('lets an admin delete an event and removes it from the list and search', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { code: 'CANCELLED-CONCERT' });
    const response = await deleteEvent(origin, eventPath(event.id), adminToken);
    assert.equal(response.status, 204);
    assert.equal(await response.text(), '');

    const listed = await getWithToken(origin, eventsPath, memberToken);
    assert.deepEqual(await listed.json(), { events: [] });
    const searched = await getWithToken(origin, `${eventsPath}/search?name=concert`, memberToken);
    assert.deepEqual(await searched.json(), { events: [] });
    const savedEvent = database.prepare('SELECT deleted_at FROM events WHERE id = ?').get(event.id);
    assert.ok(typeof savedEvent?.deleted_at === 'string');
  });
});
