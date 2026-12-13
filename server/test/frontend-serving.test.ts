import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { createApp } from '../src/app.ts';
import { testJwtSecret, withTestServer, type TestServer } from './test-server.ts';

const html = '<!doctype html><title>BookMyEvent test build</title><script type="module" src="/assets/main-abc123.js"></script>';
const javascript = 'document.title = "BookMyEvent";';
const navigationHeaders = { Accept: 'text/html' };

function withBuiltFrontend(context: TestContext, run: (server: TestServer) => Promise<void>): Promise<void> {
  const frontendDirectory = mkdtempSync(join(tmpdir(), 'book-my-event-web-'));
  context.after(() => rmSync(frontendDirectory, { recursive: true, force: true }));
  mkdirSync(join(frontendDirectory, 'assets'));
  writeFileSync(join(frontendDirectory, 'index.html'), html);
  writeFileSync(join(frontendDirectory, 'assets', 'main-abc123.js'), javascript);

  return withTestServer(context, run, (database) => createApp({ database, jwtSecret: testJwtSecret, frontendDirectory }));
}

test('serves built assets and the React entry point on direct navigation', async (context) => {
  await withBuiltFrontend(context, async ({ origin }) => {
    for (const path of ['/', '/login', '/events', '/bookings?from=events', '/admin']) {
      const response = await fetch(new URL(path, origin), { headers: navigationHeaders });
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
      assert.equal(response.headers.get('cache-control'), 'no-cache');
      assert.equal(await response.text(), html);
    }

    const response = await fetch(new URL('/assets/main-abc123.js', origin));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /javascript/);
    assert.equal(await response.text(), javascript);
  });
});

test('keeps missing API routes and file requests out of the React fallback', async (context) => {
  await withBuiltFrontend(context, async ({ origin }) => {
    for (const path of ['/api', '/api/unknown', '/API/unknown', '/assets/absent', '/assets/missing.js', '/favicon.ico']) {
      const response = await fetch(new URL(path, origin), { headers: navigationHeaders });
      assert.equal(response.status, 404, path);
      assert.equal((await response.json()).error.code, 'NOT_FOUND');
    }

    const jsonRequest = await fetch(new URL('/bookings', origin), { headers: { Accept: 'application/json' } });
    assert.equal(jsonRequest.status, 404);
    assert.equal((await jsonRequest.json()).error.code, 'NOT_FOUND');

    const postRequest = await fetch(new URL('/bookings', origin), { method: 'POST', headers: navigationHeaders });
    assert.equal(postRequest.status, 404);
    assert.equal((await postRequest.json()).error.code, 'NOT_FOUND');

    const protectedRequest = await fetch(new URL('/api/events', origin), { headers: navigationHeaders });
    assert.equal(protectedRequest.status, 401);
  });
});
