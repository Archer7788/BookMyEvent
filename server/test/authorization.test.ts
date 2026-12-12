import assert from 'node:assert/strict';
import type { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import express from 'express';
import { SignJWT } from 'jose';
import { createAuthGuards } from '../src/auth/authorization.ts';
import { createAccessTokenSigner } from '../src/auth/token.ts';
import { initializeSchema } from '../src/database.ts';
import { testJwtSecret, withTestServer } from './test-server.ts';

const protectedPath = '/test/protected';
const adminPath = '/test/admin';
const member = { id: 'member-id', name: 'Regular User', email: 'member@example.com', role: 'user' };
const admin = { id: 'admin-id', name: 'Event Admin', email: 'admin@example.com', role: 'admin' };
const issueToken = createAccessTokenSigner(testJwtSecret);

function createTestApplication(database: DatabaseSync) {
  initializeSchema(database);
  const insertUser = database.prepare('INSERT INTO users (id, name, email, role, password_hash) VALUES (?, ?, ?, ?, ?)');
  for (const account of [member, admin]) {
    insertUser.run(account.id, account.name, account.email, account.role, 'unused-in-authorization-tests');
  }

  const { requireUser, requireAdmin } = createAuthGuards(database, testJwtSecret);
  const app = express();
  app.get(protectedPath, requireUser, (_request, response) => {
    response.json({ user: response.locals.user });
  });
  app.get(adminPath, requireAdmin, (_request, response) => {
    response.json({ user: response.locals.user });
  });
  return app;
}

function getWithToken(origin: URL, path: string, token: string): Promise<Response> {
  return fetch(new URL(path, origin), { headers: { Authorization: `Bearer ${token}` } });
}

async function assertAccessError(response: Response, status: number, code: string): Promise<void> {
  assert.equal(response.status, status);
  const { error } = await response.json();
  assert.equal(error.code, code);
  assert.ok(typeof error.message === 'string' && error.message.length > 0);
}

test('requires a bearer token on both protected and admin routes', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    for (const path of [protectedPath, adminPath]) {
      const response = await fetch(new URL(path, origin));
      assert.equal(response.headers.get('www-authenticate'), 'Bearer');
      await assertAccessError(response, 401, 'UNAUTHORIZED');
    }

    const basicAuth = await fetch(new URL(protectedPath, origin), {
      headers: { Authorization: `Basic ${await issueToken(member.id)}` },
    });
    await assertAccessError(basicAuth, 401, 'UNAUTHORIZED');
  }, createTestApplication);
});

test('rejects malformed JWTs and tokens with invalid signatures, claims, or user IDs', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    const issuedAt = Math.floor(Date.now() / 1000) - 120;
    const signingKey = new TextEncoder().encode(testJwtSecret);
    const createMemberJwt = () => new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer('book-my-event')
      .setAudience('book-my-event')
      .setSubject(member.id)
      .setIssuedAt(issuedAt);

    const issueUntrustedToken = createAccessTokenSigner('book-my-event-alternate-test-signing-secret');
    const invalidTokens = [
      'not-a-jwt',
      await createMemberJwt().setExpirationTime(issuedAt + 60).sign(signingKey),
      await createMemberJwt().sign(signingKey),
      await createMemberJwt().setAudience('unrelated-api').setExpirationTime(issuedAt + 600).sign(signingKey),
      await issueUntrustedToken(member.id),
      await issueToken('unknown-user-id'),
    ];

    for (const token of invalidTokens) {
      await assertAccessError(await getWithToken(origin, protectedPath, token), 401, 'UNAUTHORIZED');
    }
  }, createTestApplication);
});

test('allows a valid JWT and exposes the user identity without password data', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    const response = await getWithToken(origin, protectedPath, await issueToken(member.id));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { user: member });
  }, createTestApplication);
});

test('requires the current SQLite admin role even when a token is still valid', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    const memberToken = await issueToken(member.id);
    await assertAccessError(await getWithToken(origin, adminPath, memberToken), 403, 'FORBIDDEN');

    const adminToken = await issueToken(admin.id);
    const allowed = await getWithToken(origin, adminPath, adminToken);
    assert.equal(allowed.status, 200);
    assert.deepEqual(await allowed.json(), { user: admin });

    database.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(admin.id);
    await assertAccessError(await getWithToken(origin, adminPath, adminToken), 403, 'FORBIDDEN');
  }, createTestApplication);
});
