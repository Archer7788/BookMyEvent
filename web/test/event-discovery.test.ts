import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookingAvailability, eventSearchPath, readTicketQuantity } from '../src/event-discovery.ts';

test('loads the upcoming list for empty filters and encodes every search filter', () => {
  assert.equal(eventSearchPath(new URLSearchParams('name=%20&unrelated=value')), '/api/events');
  const filters = new URLSearchParams({
    name: ' Jazz & Blues ', venue: 'River Hall', category: 'Concert',
    from: '2027-06-12', to: '2027-06-14', minPrice: '0', maxPrice: '199.50',
  });
  const url = new URL(eventSearchPath(filters), 'http://localhost');
  assert.equal(url.pathname, '/api/events/search');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    name: 'Jazz & Blues', venue: 'River Hall', category: 'Concert',
    from: new Date(2027, 5, 12).toISOString(),
    to: new Date(2027, 5, 14, 23, 59, 59, 999).toISOString(),
    minPrice: '0', maxPrice: '199.50',
  });
});

test('disables sold-out events and events at or after their start time', () => {
  const startsAt = '2027-06-12T18:00:00.000Z';
  const start = Date.parse(startsAt);
  assert.equal(bookingAvailability({ startsAt, seatsAvailable: 4 }, start - 1), 'available');
  assert.equal(bookingAvailability({ startsAt, seatsAvailable: 0 }, start - 1), 'sold-out');
  assert.equal(bookingAvailability({ startsAt, seatsAvailable: 4 }, start), 'started');
  assert.equal(bookingAvailability({ startsAt, seatsAvailable: 4 }, start + 1), 'started');
});

test('accepts only whole ticket quantities within the available seats', () => {
  assert.equal(readTicketQuantity('1', 4), 1);
  assert.equal(readTicketQuantity('4', 4), 4);
  for (const quantity of ['', '0', '-1', '5', '2.5', '1e1', 'NaN']) {
    assert.equal(readTicketQuantity(quantity, 4), null, quantity);
  }
  assert.equal(readTicketQuantity('1', 0), null);
});
