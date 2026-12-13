import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoAdmin, seedJudgingDemo, seedPublicEventCatalog } from '../src/demo/seed.ts';
import { getWithToken, postJson, withTestServer } from './test-server.ts';

test('a fresh demo provides a working admin, two example bookings, and ten varied events for new members', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    await seedJudgingDemo(database);
    const login = await postJson(origin, '/api/auth/login', demoAdmin);
    assert.equal(login.status, 200);
    const admin = await login.json();
    assert.equal(admin.user.role, 'admin');
    const history = await getWithToken(origin, '/api/bookings/me', admin.token);
    const { bookings } = await history.json();
    assert.deepEqual(bookings.map(({ tickets }: { tickets: number }) => tickets).sort((a: number, b: number) => a - b), [4, 8]);

    const registration = await postJson(origin, '/api/auth/register', {
      name: 'Demo Reviewer', email: 'reviewer@example.com', password: 'reviewer-test-password',
    });
    assert.equal(registration.status, 201);
    const reviewer = await registration.json();
    const list = await getWithToken(origin, '/api/events', reviewer.token);
    const { events } = await list.json();
    assert.equal(events.length, 10);
    assert.equal(new Set(events.map(({ category }: { category: string }) => category)).size, 6);
    assert.ok(events.some(({ seatsAvailable }: { seatsAvailable: number }) => seatsAvailable === 0));
    assert.ok(events.some(({ ticketPrice }: { ticketPrice: number }) => ticketPrice === 0));
    const group = await getWithToken(origin, '/api/events/search?groupSize=4&maxTotal=2000', reviewer.token);
    const groupResults = (await group.json()).events;
    assert.ok(groupResults.length > 0 && groupResults.length < events.length);
  });
});

test('the public demo seeds listings once and creates no demo accounts', async (context) => {
  await withTestServer(context, async ({ database }) => {
    seedPublicEventCatalog(database);
    database.prepare('UPDATE events SET seats_available = 12 WHERE code = ?').run('DEMO-JAZZ');
    seedPublicEventCatalog(database);
    assert.equal(database.prepare('SELECT COUNT(*) AS total FROM events').get()?.total, 10);
    assert.equal(database.prepare('SELECT COUNT(*) AS total FROM users').get()?.total, 0);
    assert.equal(database.prepare('SELECT seats_available FROM events WHERE code = ?').get('DEMO-JAZZ')?.seats_available, 12);
  });
});
