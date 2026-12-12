import assert from 'node:assert/strict';
import { test } from 'node:test';
import { postJson, verifyTestAccessToken, withTestServer } from './test-server.ts';

const loginPath = '/api/auth/login';
const account = {
  name: 'Asha Rao',
  email: 'asha@example.com',
  password: '  login-test-password  ',
};

async function registerTestUser(origin: URL) {
  const response = await postJson(origin, '/api/auth/register', account);
  assert.equal(response.status, 201);
  const { user } = await response.json();
  return user;
}

test('logs in with a case-insensitive email and returns a signed JWT for the user', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    const registeredUser = await registerTestUser(origin);

    const response = await postJson(origin, loginPath, {
      email: ` ${account.email.toUpperCase()} `,
      password: account.password,
    });

    assert.equal(response.status, 200);
    const { user, token } = await response.json();
    assert.deepEqual(user, registeredUser);
    const { payload } = await verifyTestAccessToken(token);
    assert.equal(payload.sub, registeredUser.id);
    assert.ok(typeof payload.exp === 'number' && typeof payload.iat === 'number');
    assert.equal(payload.exp - payload.iat, 3600);
  });
});

test('returns the same 401 error for an incorrect password and an unknown email', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    await registerTestUser(origin);

    const incorrectPassword = await postJson(origin, loginPath, {
      email: account.email,
      password: account.password.trim(),
    });
    const unknownEmail = await postJson(origin, loginPath, {
      email: 'unknown@example.com',
      password: account.password,
    });

    assert.equal(incorrectPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    const incorrectPasswordBody = await incorrectPassword.json();
    assert.equal(incorrectPasswordBody.error.code, 'INVALID_CREDENTIALS');
    assert.deepEqual(await unknownEmail.json(), incorrectPasswordBody);
  });
});

test('returns a clear 400 error for invalid login fields', async (context) => {
  await withTestServer(context, async ({ origin }) => {
    const invalidCredentials = [
      { email: account.email },
      { email: 'invalid-email', password: account.password },
      { email: account.email, password: 123 },
    ];

    for (const credentials of invalidCredentials) {
      const response = await postJson(origin, loginPath, credentials);
      assert.equal(response.status, 400);
      const { error } = await response.json();
      assert.equal(error.code, 'INVALID_REQUEST');
      assert.ok(typeof error.message === 'string' && error.message.length > 0);
    }
  });
});
