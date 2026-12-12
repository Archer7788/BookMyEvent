import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withTestServer } from './test-server.ts';

const registration = {
  name: 'Mira Patel',
  email: 'mira@example.com',
  password: 'registration-test-password',
};

function register(origin: URL, body: object): Promise<Response> {
  return fetch(new URL('/api/auth/register', origin), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('registers a user, stores a password hash, and returns an access token', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    const response = await register(origin, registration);

    assert.equal(response.status, 201);
    const { user, token } = await response.json();
    assert.ok(typeof user.id === 'string' && user.id.length > 0);
    assert.deepEqual(user, {
      id: user.id,
      name: registration.name,
      email: registration.email,
      role: 'user',
    });
    assert.match(token, /^[\w-]+\.[\w-]+\.[\w-]+$/);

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
    const first = await register(origin, registration);
    assert.equal(first.status, 201);
    await first.json();

    const duplicate = await register(origin, {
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
      const response = await register(origin, invalidRegistration);
      assert.equal(response.status, 400);
      const { error } = await response.json();
      assert.equal(error.code, 'INVALID_REQUEST');
    }

    const result = database.prepare('SELECT COUNT(*) AS count FROM users').get();
    assert.equal(result?.count, 0);
  });
});

test('public registration creates a regular user even if admin is requested', async (context) => {
  await withTestServer(context, async ({ origin, database }) => {
    const response = await register(origin, { ...registration, role: 'admin' });

    assert.equal(response.status, 201);
    const { user } = await response.json();
    assert.equal(user.role, 'user');
    const savedUser = database.prepare('SELECT role FROM users WHERE id = ?').get(user.id);
    assert.equal(savedUser?.role, 'user');
  });
});
