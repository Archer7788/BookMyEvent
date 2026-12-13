import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookingAvailability, featuredEvents, eventSearchPath, groupSizeForSearch, readTicketQuantity } from '../src/event-discovery.ts';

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

test('converts alternate forms of valid numeric prices to the API decimal format', () => {
  const filters = new URLSearchParams({ minPrice: '.50', maxPrice: '1e2' });
  const url = new URL(eventSearchPath(filters), 'http://localhost');
  assert.deepEqual(Object.fromEntries(url.searchParams), { minPrice: '0.50', maxPrice: '100.00' });
});

test('leaves invalid prices for the API to reject instead of rounding or discarding them', () => {
  for (const value of ['1e-3', '-.5', '0x10', 'Infinity', '1e50']) {
    const filters = new URLSearchParams({ minPrice: value });
    const url = new URL(eventSearchPath(filters), 'http://localhost');
    assert.equal(url.searchParams.get('minPrice'), value);
  }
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

test('rejects quantities over ten even when more seats are available', () => {
  assert.equal(readTicketQuantity('10', 20), 10);
  assert.equal(readTicketQuantity('11', 20), null);
});

test('sends the group quantity and total budget as distinct search criteria', () => {
  const filters = new URLSearchParams('groupSize=4&maxTotal=2e3&maxPrice=600');
  assert.equal(groupSizeForSearch(filters), 4);
  const url = new URL(eventSearchPath(filters), 'http://localhost');
  assert.deepEqual(Object.fromEntries(url.searchParams), { groupSize: '4', maxTotal: '2000.00', maxPrice: '600' });
  assert.equal(groupSizeForSearch(new URLSearchParams('maxTotal=0')), 1);
  assert.equal(groupSizeForSearch(new URLSearchParams()), null);
});

test('features only bookable events and preserves the order of the upcoming list', () => {
  const now = Date.parse('2027-05-01T00:00:00Z');
  const upcoming = { startsAt: '2027-06-01T00:00:00Z', seatsAvailable: 10 };
  const events = [
    { ...upcoming, code: 'FIRST' },
    { ...upcoming, code: 'DEMO-DERBY', seatsAvailable: 0 },
    { ...upcoming, code: 'DEMO-JAZZ', startsAt: new Date(now).toISOString() },
    { ...upcoming, code: 'DEMO-INDIE' },
    { ...upcoming, code: 'SECOND' },
    { ...upcoming, code: 'THIRD' },
  ];
  assert.deepEqual(featuredEvents(events, now).map(event => event.code), ['DEMO-INDIE', 'FIRST', 'SECOND']);
  assert.equal(events[0].code, 'FIRST');
  assert.deepEqual(featuredEvents(events, Date.parse(upcoming.startsAt)), []);
});
