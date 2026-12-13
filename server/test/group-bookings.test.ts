import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertApiError, availableSeats, bookPath, bookTestTickets, cancelTestBooking, issueOtherMemberToken, myBookingsPath } from './booking-fixtures.ts';
import { createTestEvent, eventPath, eventsPath, withEventUsers } from './event-fixtures.ts';
import { getWithToken, postJson, sendJson } from './test-server.ts';

test('releases only the selected tickets at their purchase price and rejects a stale retry', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 10, ticketPrice: 299.95 });
    const booking = await bookTestTickets(origin, event.id, 4, memberToken);
    const updated = await sendJson(origin, eventPath(event.id), 'PUT', { ticketPrice: 500 }, adminToken);
    assert.equal(updated.status, 200);
    const path = `/api/bookings/${booking.id}/release`;
    const release = { tickets: 1, expectedTickets: 4 };
    const otherToken = await issueOtherMemberToken(database);
    await assertApiError(await postJson(origin, path, release, otherToken), 403, 'FORBIDDEN');
    await assertApiError(await postJson(origin, path, { tickets: 4, expectedTickets: 4 }, memberToken), 400, 'INVALID_RELEASE_COUNT');

    const attempts = await Promise.all([postJson(origin, path, release, memberToken), postJson(origin, path, release, memberToken)]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
    const success = attempts.find(({ status }) => status === 200);
    const rejected = attempts.find(({ status }) => status === 409);
    assert.ok(success && rejected);
    assert.deepEqual(await success.json(), {
      booking: { ...booking, tickets: 3, totalPrice: 899.85, releasedTickets: 1 }, seatsAvailable: 7,
    });
    await assertApiError(rejected, 409, 'BOOKING_CHANGED');
    const history = await getWithToken(origin, myBookingsPath, memberToken);
    assert.equal((await history.json()).bookings[0].tickets, 3);
    assert.equal(availableSeats(database, event.id), 7);

    await bookTestTickets(origin, event.id, 7, memberToken);
    const cancellation = await cancelTestBooking(origin, booking.id, memberToken);
    assert.equal(cancellation.status, 200);
    assert.equal((await cancellation.json()).seatsAvailable, 3);
  });
});

test('finds group tickets within the total budget, inventory, and account allowance', async (context) => {
  await withEventUsers(context, async ({ origin, adminToken, memberToken }) => {
    const match = await createTestEvent(origin, adminToken, { code: 'MATCH', ticketPrice: 500, seatsAvailable: 4 });
    const limited = await createTestEvent(origin, adminToken, { code: 'ACCOUNT-LIMIT', ticketPrice: 400, seatsAvailable: 20 });
    await bookTestTickets(origin, limited.id, 7, memberToken);
    await createTestEvent(origin, adminToken, { code: 'PRICE-LIMIT', ticketPrice: 500.01, seatsAvailable: 10 });
    await createTestEvent(origin, adminToken, { code: 'SEATS-LIMIT', ticketPrice: 400, seatsAvailable: 3 });
    const search = `${eventsPath}/search`;

    const response = await getWithToken(origin, `${search}?groupSize=4&maxTotal=2000`, memberToken);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).events.map(({ id }: { id: string }) => id), [match.id]);

    for (const query of ['groupSize=11', 'groupSize=1.5', 'groupSize=0', 'maxTotal=-1']) {
      await assertApiError(await getWithToken(origin, `${search}?${query}`, memberToken), 400, 'INVALID_REQUEST');
    }
  });
});

test('requires a fresh price confirmation after the event price changes', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 8, ticketPrice: 300 });
    const updated = await sendJson(origin, eventPath(event.id), 'PUT', { ticketPrice: 400 }, adminToken);
    assert.equal(updated.status, 200);
    const bookingPath = bookPath(event.id);
    const stale = await postJson(origin, bookingPath, { tickets: 4, expectedTicketPrice: 300 }, memberToken);
    assert.equal(stale.status, 409);
    const { error } = await stale.json();
    assert.equal(error.code, 'PRICE_CHANGED');
    assert.equal(error.details.currentTicketPrice, 400);
    assert.equal(availableSeats(database, event.id), 8);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM bookings').get()?.count, 0);
    await assertApiError(await postJson(origin, bookingPath, { tickets: 4, expectedTicketPrice: '400' }, memberToken), 400, 'INVALID_REQUEST');

    const confirmed = await postJson(origin, bookingPath, { tickets: 4, expectedTicketPrice: 400 }, memberToken);
    assert.equal(confirmed.status, 201);
    assert.equal((await confirmed.json()).booking.totalPrice, 1600);
    assert.equal(availableSeats(database, event.id), 4);
  });
});
