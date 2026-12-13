import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assertApiError,
  availableSeats,
  bookPath,
  bookTestTickets,
  cancelTestBooking,
  issueOtherMemberToken,
  myBookingsPath,
} from './booking-fixtures.ts';
import { createTestEvent, eventPath, eventsPath, withEventUsers } from './event-fixtures.ts';
import { getWithToken, postJson, sendJson } from './test-server.ts';

test('returns only the user’s bookings and preserves their price when the event is changed or deleted', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const otherToken = await issueOtherMemberToken(database);
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 5 });
    const booking = await bookTestTickets(origin, event.id, 2, memberToken);
    await bookTestTickets(origin, event.id, 1, otherToken);

    const updated = await sendJson(origin, eventPath(event.id), 'PUT', { ticketPrice: 75 }, adminToken);
    assert.equal(updated.status, 200);
    const removed = await fetch(new URL(eventPath(event.id), origin), {
      method: 'DELETE', headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(removed.status, 204);

    const response = await getWithToken(origin, myBookingsPath, memberToken);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      bookings: [{
        ...booking,
        event: {
          id: event.id,
          code: event.code,
          name: event.name,
          venue: event.venue,
          category: event.category,
          startsAt: event.startsAt,
          deleted: true,
        },
      }],
    });
    assert.equal(booking.totalPrice, 59.9);
    const empty = await getWithToken(origin, myBookingsPath, adminToken);
    assert.equal(empty.status, 200);
    assert.deepEqual(await empty.json(), { bookings: [] });
  });
});

test('cancels a booking, returns its seats exactly once, and retains the cancelled record', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 5 });
    const booking = await bookTestTickets(origin, event.id, 2, memberToken);
    const responses = await Promise.all([
      cancelTestBooking(origin, booking.id, memberToken),
      cancelTestBooking(origin, booking.id, memberToken),
    ]);
    assert.deepEqual(responses.map((response) => response.status).sort((a, b) => a - b), [200, 409]);
    const cancelled = responses.find((response) => response.status === 200);
    const repeated = responses.find((response) => response.status === 409);
    assert.ok(cancelled && repeated);

    assert.deepEqual(await cancelled.json(), {
      booking: { ...booking, status: 'cancelled' },
      seatsAvailable: 5,
    });
    await assertApiError(repeated, 409, 'BOOKING_ALREADY_CANCELLED');
    assert.equal(availableSeats(database, event.id), 5);
    assert.equal(database.prepare('SELECT status FROM bookings WHERE id = ?').get(booking.id)?.status, 'cancelled');
    const history = await getWithToken(origin, myBookingsPath, memberToken);
    assert.equal(history.status, 200);
    const { bookings } = await history.json();
    assert.equal(bookings.length, 1);
    assert.equal(bookings[0].status, 'cancelled');
  });
});

test('requires sign-in for booking history and lets only the booking owner cancel', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const otherToken = await issueOtherMemberToken(database);
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 5 });
    const booking = await bookTestTickets(origin, event.id, 2, memberToken);

    await assertApiError(await fetch(new URL(myBookingsPath, origin)), 401, 'UNAUTHORIZED');
    await assertApiError(await cancelTestBooking(origin, booking.id), 401, 'UNAUTHORIZED');
    for (const token of [otherToken, adminToken]) {
      await assertApiError(await cancelTestBooking(origin, booking.id, token), 403, 'FORBIDDEN');
    }
    await assertApiError(await cancelTestBooking(origin, 'missing-booking', memberToken), 404, 'BOOKING_NOT_FOUND');
    assert.equal(availableSeats(database, event.id), 3);
    assert.equal(database.prepare('SELECT status FROM bookings WHERE id = ?').get(booking.id)?.status, 'confirmed');
  });
});

test('refuses cancellation after the event starts without returning seats', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 5 });
    const booking = await bookTestTickets(origin, event.id, 2, memberToken);
    const update = await sendJson(origin, eventPath(event.id), 'PUT', {
      startsAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    }, adminToken);
    assert.equal(update.status, 200);

    await assertApiError(await cancelTestBooking(origin, booking.id, memberToken), 409, 'EVENT_STARTED');
    assert.equal(availableSeats(database, event.id), 3);
    assert.equal(database.prepare('SELECT status FROM bookings WHERE id = ?').get(booking.id)?.status, 'confirmed');
  });
});

test('closes event discovery, booking, and cancellation at the start time', async (context) => {
  context.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const startsAt = new Date(Date.now() + 1000).toISOString();
    const event = await createTestEvent(origin, adminToken, { startsAt, seatsAvailable: 5 });
    const booking = await bookTestTickets(origin, event.id, 2, memberToken);

    context.mock.timers.tick(1000);

    for (const path of [eventsPath, `${eventsPath}/search`]) {
      const upcoming = await getWithToken(origin, path, memberToken);
      assert.equal(upcoming.status, 200);
      assert.deepEqual(await upcoming.json(), { events: [] });
    }
    await assertApiError(await postJson(origin, bookPath(event.id), { tickets: 1 }, memberToken), 409, 'EVENT_STARTED');
    await assertApiError(await cancelTestBooking(origin, booking.id, memberToken), 409, 'EVENT_STARTED');
    assert.equal(availableSeats(database, event.id), 3);
    const records = database.prepare('SELECT id, status FROM bookings').all();
    assert.deepEqual(records.map((record) => ({ ...record })), [{ id: booking.id, status: 'confirmed' }]);
  });
});

test('keeps a booking confirmed if returning its seats fails', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 5 });
    const booking = await bookTestTickets(origin, event.id, 2, memberToken);
    database.exec(`
      CREATE TRIGGER reject_seat_restore BEFORE UPDATE OF seats_available ON events
      BEGIN
        SELECT RAISE(ABORT, 'Simulated seat restore failure');
      END;
    `);

    await assertApiError(await cancelTestBooking(origin, booking.id, memberToken), 500, 'INTERNAL_ERROR');
    assert.equal(availableSeats(database, event.id), 3);
    assert.equal(database.prepare('SELECT status FROM bookings WHERE id = ?').get(booking.id)?.status, 'confirmed');
  });
});
