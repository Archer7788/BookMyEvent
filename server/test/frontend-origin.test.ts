import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.ts';
import { testJwtSecret, withTestServer } from './test-server.ts';

const frontendOrigin = 'https://example.github.io';

test('allows browser API requests from the configured Pages origin', async context => {
  await withTestServer(context, async ({ origin }) => {
    const url = new URL('/api/events', origin);
    const preflight = await fetch(url, {
      method: 'OPTIONS',
      headers: {
        Origin: frontendOrigin,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), frontendOrigin);
    assert.match(preflight.headers.get('access-control-allow-headers') ?? '', /authorization/i);
    assert.match(preflight.headers.get('vary') ?? '', /origin/i);

    const response = await fetch(url, { headers: { Origin: frontendOrigin } });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('access-control-allow-origin'), frontendOrigin);

    const other = await fetch(url, { headers: { Origin: 'https://other.example' } });
    assert.equal(other.headers.get('access-control-allow-origin'), null);
    assert.match(other.headers.get('vary') ?? '', /origin/i);
  }, database => createApp({ database, jwtSecret: testJwtSecret, frontendOrigin }));
});
