import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTestEvent, eventsPath, withEventUsers } from './event-fixtures.ts';
import { getWithToken, withTestServer } from './test-server.ts';

const searchPath = `${eventsPath}/search`;
const dayInMilliseconds = 24 * 60 * 60 * 1000;

test('searches upcoming events by text, category, inclusive date and price ranges', async (context) => {
  await withEventUsers(context, async ({ origin, adminToken, memberToken }) => {
    const now = Date.now();
    const concert = await createTestEvent(origin, adminToken, {
      code: 'CITY-JAZZ', name: 'City Jazz Night', venue: 'River Hall', ticketPrice: 20.5,
      startsAt: new Date(now + dayInMilliseconds).toISOString(),
    });
    const workshop = await createTestEvent(origin, adminToken, {
      code: 'JAZZ-WORKSHOP', name: 'Jazz 100% Café Workshop', venue: 'Library Annex', category: 'conference',
      startsAt: new Date(now + 2 * dayInMilliseconds).toISOString(), ticketPrice: 10, seatsAvailable: 0,
    });
    const theatre = await createTestEvent(origin, adminToken, {
      code: 'CITY-THEATRE', name: 'City Theatre', venue: 'River Hall', category: 'theatre', ticketPrice: 30,
      startsAt: new Date(now + 3 * dayInMilliseconds).toISOString(),
    });
    await createTestEvent(origin, adminToken, {
      code: 'PAST-JAZZ', name: 'Past City Jazz', venue: 'River Hall', ticketPrice: 20.5,
      startsAt: new Date(now - dayInMilliseconds).toISOString(),
    });

    const cases: [Record<string, string>, (typeof concert)[]][] = [
      [{}, [concert, workshop, theatre]],
      [{ name: ' JAZZ ' }, [concert, workshop]],
      [{ name: '%' }, [workshop]],
      [{ name: 'CAFÉ' }, [workshop]],
      [{ venue: 'rIvEr' }, [concert, theatre]],
      [{ category: 'CONCERT' }, [concert]],
      [{ from: concert.startsAt, to: workshop.startsAt }, [concert, workshop]],
      [{ from: workshop.startsAt.slice(0, 10), to: workshop.startsAt.slice(0, 10) }, [workshop]],
      [{ minPrice: '10', maxPrice: '20.50' }, [concert, workshop]],
      [{ name: 'city', venue: 'river', category: 'theatre', from: concert.startsAt, minPrice: '25' }, [theatre]],
      [{ name: 'no matching name' }, []],
    ];

    for (const [filters, events] of cases) {
      const query = new URLSearchParams(filters).toString();
      const response = await getWithToken(origin, `${searchPath}?${query}`, memberToken);
      assert.equal(response.status, 200, query);
      assert.deepEqual(await response.json(), { events }, query);
    }
  });
});

test('returns clear errors for invalid search values, repeated filters, and reversed ranges', async (context) => {
  await withEventUsers(context, async ({ origin, memberToken }) => {
    const invalidQueries = [
      'from=tomorrow',
      'from=2035-06-02T12:00:00Z&to=2035-06-01T12:00:00Z',
      'minPrice=-1',
      'maxPrice=1.234',
      'minPrice=31&maxPrice=30',
      'name=city&name=jazz',
    ];

    for (const query of invalidQueries) {
      const response = await getWithToken(origin, `${searchPath}?${query}`, memberToken);
      assert.equal(response.status, 400, query);
      const { error } = await response.json();
      assert.equal(error.code, 'INVALID_REQUEST');
      assert.ok(typeof error.message === 'string' && error.message.length > 0);
    }
  });
});

test('requires sign-in to search events', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    const response = await fetch(new URL(`${searchPath}?name=concert`, origin));
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, 'UNAUTHORIZED');
  });
});
