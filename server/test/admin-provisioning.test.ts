import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { eventInput, eventsPath } from './event-fixtures.ts';
import { postJson, seedTestUser, testUsers, withTestServer } from './test-server.ts';

const grantAdminScript = fileURLToPath(new URL('../src/auth/grant-admin.ts', import.meta.url));

function grantAdmin(filename: string, ...args: string[]) {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', grantAdminScript, ...args], {
    encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: filename },
    timeout: 10000,
  });
  assert.ifError(result.error);
  return result;
}

test('promotes a registered account in the application database and enables admin access', async (context) => {
  await withTestServer(context, async ({ origin, database, filename }) => {
    seedTestUser(database, testUsers.member);
    const credentials = { name: 'Event Operator', email: 'operator@example.com', password: 'admin-test-password' };
    const registration = await postJson(origin, '/api/auth/register', credentials);
    assert.equal(registration.status, 201);
    const registered = await registration.json();
    assert.equal(registered.user.role, 'user');
    const rejected = await postJson(origin, eventsPath, eventInput, registered.token);
    assert.equal(rejected.status, 403);

    const result = grantAdmin(filename, ' OPERATOR@EXAMPLE.COM ');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /administrator access/i);
    assert.equal(database.prepare('SELECT role FROM users WHERE id = ?').get(testUsers.member.id)?.role, 'user');

    const login = await postJson(origin, '/api/auth/login', {
      email: credentials.email,
      password: credentials.password,
    });
    assert.equal(login.status, 200);
    const signedIn = await login.json();
    assert.equal(signedIn.user.role, 'admin');
    const created = await postJson(origin, eventsPath, eventInput, signedIn.token);
    assert.equal(created.status, 201);
  });
});

test('reports missing arguments and unknown accounts without changing existing users', async (context) => {
  await withTestServer(context, async ({ database, filename }) => {
    seedTestUser(database, testUsers.member);

    const missingArgument = grantAdmin(filename);
    assert.equal(missingArgument.status, 1);
    assert.match(missingArgument.stderr, /usage/i);

    const unknownAccount = grantAdmin(filename, 'unknown@example.com');
    assert.equal(unknownAccount.status, 1);
    assert.match(unknownAccount.stderr, /no registered account/i);
    const roles = database.prepare('SELECT role FROM users').all();
    assert.deepEqual(roles.map(({ role }) => role), ['user']);
  });
});
