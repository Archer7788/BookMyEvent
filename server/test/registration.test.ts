import assert from 'node:assert/strict';
import { test } from 'node:test';
import { postJson, verifyTestAccessToken, withTestServer } from './test-server.ts';

const registrationPath = '/api/auth/register';
const registration = {
  name: 'Mira Patel',
  email: 'mira@example.com',
  password: 'registration-test-password',
};

test('registers a user, stores a password hash, and returns an access token', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    const response = await postJson(origin, registrationPath, registration);

    assert.equal(response.status, 201);
    const { user, token } = await response.json();
    assert.ok(typeof user.id === 'string' && user.id.length > 0);
    assert.deepEqual(user, {
      id: user.id,
      name: registration.name,
      email: registration.email,
      role: 'user',
    });
    const { payload } = await verifyTestAccessToken(token);
    assert.equal(payload.sub, user.id);
    assert.ok(typeof payload.exp === 'number' && typeof payload.iat === 'number');
    assert.equal(payload.exp - payload.iat, 3600);

    const savedUser = database.prepare(
      'SELECT id, name, email, role, password_hash FROM users WHERE id = ?',
    ).get(user.id);
    assert.ok(savedUser);
    const { password_hash: passwordHash, ...publicFields } = savedUser;
    assert.deepEqual(publicFields, user);
    assert.ok(typeof passwordHash === 'string' && passwordHash.length > 0);
    assert.notEqual(passwordHash, registration.password);
  });
});

test('rejects duplicate email addresses regardless of letter case', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    const first = await postJson(origin, registrationPath, registration);
    assert.equal(first.status, 201);
    await first.json();

    const duplicate = await postJson(origin, registrationPath, {
      ...registration,
      email: 'MIRA@EXAMPLE.COM',
    });

    assert.equal(duplicate.status, 409);
    const { error } = await duplicate.json();
    assert.equal(error.code, 'EMAIL_ALREADY_REGISTERED');
    assert.match(error.message, /email/i);
  });
});

test('rejects invalid registration fields without creating a user', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    const invalidRegistrations = [
      { ...registration, name: ' ' },
      { ...registration, email: 'not-an-email' },
      { ...registration, password: 'short' },
    ];

    for (const invalidRegistration of invalidRegistrations) {
      const response = await postJson(origin, registrationPath, invalidRegistration);
      assert.equal(response.status, 400);
      const { error } = await response.json();
      assert.equal(error.code, 'INVALID_REQUEST');
    }

    const result = database.prepare('SELECT COUNT(*) AS count FROM users').get();
    assert.equal(result?.count, 0);
  });
});

test('returns JSON errors for malformed and oversized registration bodies', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    const requests = [
      { body: '{"name":', status: 400, code: 'INVALID_REQUEST' },
      { body: JSON.stringify({ name: 'a'.repeat(17 * 1024) }), status: 413, code: 'PAYLOAD_TOO_LARGE' },
    ];

    for (const request of requests) {
      const response = await fetch(new URL(registrationPath, origin), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: request.body,
      });

      assert.equal(response.status, request.status);
      const { error } = await response.json();
      assert.equal(error.code, request.code);
    }
  });
});

test('returns 415 for an unsupported JSON charset or content encoding', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    const unsupportedHeaders: HeadersInit[] = [
      { 'Content-Type': 'application/json; charset=iso-8859-1' },
      { 'Content-Type': 'application/json', 'Content-Encoding': 'unsupported' },
    ];

    for (const headers of unsupportedHeaders) {
      const response = await fetch(new URL(registrationPath, origin), {
        method: 'POST', headers, body: '{}',
      });

      assert.equal(response.status, 415);
      const { error } = await response.json();
      assert.equal(error.code, 'UNSUPPORTED_MEDIA_TYPE');
    }
  });
});

test('public registration creates a regular user even if admin is requested', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    const response = await postJson(origin, registrationPath, { ...registration, role: 'admin' });

    assert.equal(response.status, 201);
    const { user } = await response.json();
    assert.equal(user.role, 'user');
    const savedUser = database.prepare('SELECT role FROM users WHERE id = ?').get(user.id);
    assert.equal(savedUser?.role, 'user');
  });
});
