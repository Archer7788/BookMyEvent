import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localDateTimeValue, readEventForm, readSeatCount, stepTicketPrice } from '../src/admin-event-form.ts';
import { canCancelBooking } from '../src/booking-eligibility.ts';

function eventForm(overrides: Record<string, string> = {}): FormData {
  const form = new FormData();
  const values = {
    code: ' SHOW-1 ', name: 'Night Show', venue: 'City Hall', category: 'Theatre',
    startsAt: '2027-06-12T18:00', ticketPrice: '0', seatsAvailable: '0', ...overrides,
  };
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
}

test('creates a free event with zero seats and converts the local start time to UTC', () => {
  assert.deepEqual(readEventForm(eventForm()), {
    value: {
      code: 'SHOW-1', name: 'Night Show', venue: 'City Hall', category: 'theatre',
      startsAt: new Date(2027, 5, 12, 18).toISOString(), ticketPrice: 0, seatsAvailable: 0,
    },
  });
});

test('preserves stored time precision and keeps inventory out of detail edits', () => {
  const previousStart = '2027-06-12T18:00:35.123Z';
  const result = readEventForm(eventForm({ startsAt: localDateTimeValue(previousStart) }), {
    startsAt: previousStart, category: 'theatre',
  });
  assert.ok('value' in result);
  assert.equal(result.value.startsAt, previousStart);
  assert.equal('seatsAvailable' in result.value, false);
});

test('accepts Other and preserves a legacy category only when editing the original event', () => {
  const other = readEventForm(eventForm({ category: 'Other' }));
  assert.ok('value' in other);
  assert.equal(other.value.category, 'other');

  const category = 'Community meetup';
  const form = eventForm({ category });
  assert.ok('error' in readEventForm(form));
  const edited = readEventForm(form, { startsAt: new Date(2027, 5, 12, 18).toISOString(), category });
  assert.ok('value' in edited);
  assert.equal(edited.value.category, category);
});

test('validates the admin form and seat quantities', () => {
  const invalidFields: Record<string, string>[] = [
    { name: ' ' },
    { startsAt: '2027-02-30T12:00' },
    { ticketPrice: '' },
    { ticketPrice: '1.001' },
    { seatsAvailable: '2.5' },
  ];
  for (const fields of invalidFields) {
    assert.ok('error' in readEventForm(eventForm(fields)));
  }
  assert.equal(readSeatCount('0', 1), null);
  assert.equal(readSeatCount('2.5', 1), null);
  assert.equal(readSeatCount('2', 1), 2);
});

test('steps ticket prices by 100 rupees and preserves manually entered cents', () => {
  assert.equal(stepTicketPrice('', 1), '100');
  assert.equal(stepTicketPrice('0', 1), '100');
  assert.equal(stepTicketPrice('299.95', 1), '399.95');
  assert.equal(stepTicketPrice('299.95', -1), '199.95');
  assert.equal(stepTicketPrice('49.95', -1), '0');
  assert.equal(stepTicketPrice('0', -1), '0');
  assert.equal(stepTicketPrice('1.001', 1), '1.001');

  const manuallyEntered = readEventForm(eventForm({ ticketPrice: '149.99' }));
  assert.ok('value' in manuallyEntered);
  assert.equal(manuallyEntered.value.ticketPrice, 149.99);
});

test('allows cancellation only for confirmed bookings before the event starts', () => {
  const startsAt = '2027-06-12T18:00:00.000Z';
  const start = Date.parse(startsAt);
  const booking = { status: 'confirmed', event: { startsAt } } as const;
  assert.equal(canCancelBooking(booking, start - 1), true);
  assert.equal(canCancelBooking(booking, start), false);
  assert.equal(canCancelBooking(booking, start + 1), false);
  assert.equal(canCancelBooking({ ...booking, status: 'cancelled' }, start - 1), false);
});
