import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addSeatsPath,
  assertApiError,
  availableSeats,
  bookPath,
  bookTestTickets,
  cancelTestBooking,
  issueOtherMemberToken,
} from './booking-fixtures.ts';
import { createTestEvent, eventPath, withEventUsers } from './event-fixtures.ts';
import { postJson, testUsers } from './test-server.ts';

test('confirms a booking, decreases seats, and stores the price and time of purchase', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 5 });
    const before = new Date().toISOString();
    const response = await postJson(origin, bookPath(event.id), { tickets: 2 }, memberToken);

    assert.equal(response.status, 201);
    const { booking, seatsAvailable } = await response.json();
    assert.ok(typeof booking.id === 'string' && booking.id.length > 0);
    assert.equal(new Date(booking.bookedAt).toISOString(), booking.bookedAt);
    assert.ok(booking.bookedAt >= before && booking.bookedAt <= new Date().toISOString());
    assert.deepEqual(booking, {
      id: booking.id,
      userId: testUsers.member.id,
      eventId: event.id,
      tickets: 2,
      totalPrice: 59.9,
      bookedAt: booking.bookedAt,
      status: 'confirmed',
    });
    assert.equal(seatsAvailable, 3);
    assert.equal(availableSeats(database, event.id), 3);

    const stored = database.prepare(`
      SELECT user_id, event_id, tickets, total_price_cents, booked_at, status FROM bookings WHERE id = ?
    `).get(booking.id);
    assert.deepEqual({ ...stored }, {
      user_id: testUsers.member.id,
      event_id: event.id,
      tickets: 2,
      total_price_cents: 5990,
      booked_at: booking.bookedAt,
      status: 'confirmed',
    });
  });
});

test('rejects invalid ticket counts and excess demand without changing seats or creating bookings', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 3 });
    const soldOut = await createTestEvent(origin, adminToken, { code: 'SOLD-OUT', seatsAvailable: 0 });

    for (const tickets of [undefined, null, 0, -1, 1.5, '2', Number.MAX_SAFE_INTEGER + 1]) {
      const response = await postJson(origin, bookPath(event.id), { tickets }, memberToken);
      await assertApiError(response, 400, 'INVALID_TICKET_COUNT');
    }

    await assertApiError(
      await postJson(origin, bookPath(event.id), { tickets: 4 }, memberToken), 409, 'INSUFFICIENT_SEATS',
    );
    await assertApiError(
      await postJson(origin, bookPath(soldOut.id), { tickets: 1 }, memberToken), 409, 'INSUFFICIENT_SEATS',
    );
    assert.equal(availableSeats(database, event.id), 3);
    assert.equal(availableSeats(database, soldOut.id), 0);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM bookings').get()?.count, 0);
  });
});

test('rejects a booking total outside the supported range without consuming seats', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const ticketPrice = 50_000_000_000_000;
    const event = await createTestEvent(origin, adminToken, { ticketPrice, seatsAvailable: 2 });

    await assertApiError(
      await postJson(origin, bookPath(event.id), { tickets: 2 }, memberToken), 409, 'BOOKING_TOTAL_TOO_LARGE',
    );
    assert.equal(availableSeats(database, event.id), 2);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM bookings').get()?.count, 0);

    const booking = await bookTestTickets(origin, event.id, 1, memberToken);
    assert.equal(booking.totalPrice, ticketPrice);
    assert.equal(availableSeats(database, event.id), 1);
  });
});

test('limits each account to ten confirmed tickets per event across bookings', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 40 });
    const other = await createTestEvent(origin, adminToken, { code: 'SECOND-SHOW', seatsAvailable: 20 });
    const otherToken = await issueOtherMemberToken(database);
    const tooMany = await postJson(origin, bookPath(event.id), { tickets: 11 }, memberToken);
    assert.equal(tooMany.status, 409);
    assert.deepEqual((await tooMany.json()).error, {
      code: 'TICKET_LIMIT_EXCEEDED', message: 'Only 10 tickets are allowed per account for this event.',
    });

    const booking = await bookTestTickets(origin, event.id, 6, memberToken);
    await bookTestTickets(origin, event.id, 4, memberToken);
    await assertApiError(
      await postJson(origin, bookPath(event.id), { tickets: 1 }, memberToken), 409, 'TICKET_LIMIT_EXCEEDED',
    );
    assert.equal(availableSeats(database, event.id), 30);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM bookings').get()?.count, 2);

    await bookTestTickets(origin, event.id, 10, otherToken);
    await bookTestTickets(origin, other.id, 10, memberToken);
    const cancelled = await cancelTestBooking(origin, booking.id, memberToken);
    assert.equal(cancelled.status, 200);
    assert.equal((await cancelled.json()).seatsAvailable, 26);
    await bookTestTickets(origin, event.id, 6, memberToken);
    assert.equal(availableSeats(database, event.id), 20);
  });
});

test('enforces the per-account limit when booking requests arrive concurrently', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 20 });
    const responses = await Promise.all([
      postJson(origin, bookPath(event.id), { tickets: 6 }, memberToken),
      postJson(origin, bookPath(event.id), { tickets: 6 }, memberToken),
    ]);

    assert.deepEqual(responses.map(({ status }) => status).sort((a, b) => a - b), [201, 409]);
    const rejected = responses.find(({ status }) => status === 409);
    assert.ok(rejected);
    await assertApiError(rejected, 409, 'TICKET_LIMIT_EXCEEDED');
    assert.equal(availableSeats(database, event.id), 14);
  });
});

test('requires authentication and refuses bookings for started, deleted, or missing events', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const past = await createTestEvent(origin, adminToken, {
      code: 'PAST-CONCERT', startsAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    });
    const deleted = await createTestEvent(origin, adminToken, { code: 'DELETED-CONCERT' });
    const deletion = await fetch(new URL(eventPath(deleted.id), origin), {
      method: 'DELETE', headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(deletion.status, 204);

    await assertApiError(await postJson(origin, bookPath(past.id), { tickets: 1 }), 401, 'UNAUTHORIZED');
    await assertApiError(
      await postJson(origin, bookPath(past.id), { tickets: 1 }, memberToken), 409, 'EVENT_STARTED',
    );
    for (const id of [deleted.id, 'missing-event']) {
      await assertApiError(await postJson(origin, bookPath(id), { tickets: 1 }, memberToken), 404, 'EVENT_NOT_FOUND');
    }
    assert.equal(availableSeats(database, past.id), past.seatsAvailable);
    assert.equal(availableSeats(database, deleted.id), deleted.seatsAvailable);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM bookings').get()?.count, 0);
  });
});

test('does not oversell seats when different users book concurrently', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const otherToken = await issueOtherMemberToken(database);
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 3 });
    const responses = await Promise.all([
      postJson(origin, bookPath(event.id), { tickets: 2 }, memberToken),
      postJson(origin, bookPath(event.id), { tickets: 2 }, otherToken),
    ]);
    assert.deepEqual(responses.map((response) => response.status).sort((a, b) => a - b), [201, 409]);
    const rejected = responses.find((response) => response.status === 409);
    assert.ok(rejected);
    await assertApiError(rejected, 409, 'INSUFFICIENT_SEATS');
    assert.equal(availableSeats(database, event.id), 1);
    const count = database.prepare('SELECT COUNT(*) AS count, SUM(tickets) AS tickets FROM bookings').get();
    assert.deepEqual({ ...count }, { count: 1, tickets: 2 });
  });
});

test('restores the seat count when a booking cannot be written', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 5 });
    await bookTestTickets(origin, event.id, 1, memberToken);
    database.exec(`
      CREATE TRIGGER reject_booking_insert BEFORE INSERT ON bookings
      BEGIN
        SELECT RAISE(ABORT, 'Simulated booking insert failure');
      END;
    `);

    await assertApiError(
      await postJson(origin, bookPath(event.id), { tickets: 2 }, memberToken), 500, 'INTERNAL_ERROR',
    );
    assert.equal(availableSeats(database, event.id), 4);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM bookings').get()?.count, 1);
  });
});

test('only lets an admin add a valid number of seats and returns the updated event', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 3 });
    const path = addSeatsPath(event.id);
    await assertApiError(await postJson(origin, path, { seats: 2 }), 401, 'UNAUTHORIZED');
    await assertApiError(await postJson(origin, path, { seats: 2 }, memberToken), 403, 'FORBIDDEN');

    for (const seats of [undefined, 0, -1, 1.5, '2', Number.MAX_SAFE_INTEGER + 1]) {
      await assertApiError(await postJson(origin, path, { seats }, adminToken), 400, 'INVALID_SEAT_COUNT');
    }
    await assertApiError(
      await postJson(origin, path, { seats: Number.MAX_SAFE_INTEGER }, adminToken), 409, 'SEAT_LIMIT_EXCEEDED',
    );
    await assertApiError(
      await postJson(origin, addSeatsPath('missing-event'), { seats: 2 }, adminToken), 404, 'EVENT_NOT_FOUND',
    );
    assert.equal(availableSeats(database, event.id), 3);

    const response = await postJson(origin, path, { seats: 2 }, adminToken);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { event: { ...event, seatsAvailable: 5 } });
    assert.equal(availableSeats(database, event.id), 5);
  });
});

test('reserves room for already booked seats when an admin adds capacity', async (context) => {
  await withEventUsers(context, async ({ origin, database, adminToken, memberToken }) => {
    const event = await createTestEvent(origin, adminToken, { seatsAvailable: 3 });
    await bookTestTickets(origin, event.id, 1, memberToken);

    const response = await postJson(origin, addSeatsPath(event.id), {
      seats: Number.MAX_SAFE_INTEGER - 2,
    }, adminToken);
    await assertApiError(response, 409, 'SEAT_LIMIT_EXCEEDED');
    assert.equal(availableSeats(database, event.id), 2);
  });
});
