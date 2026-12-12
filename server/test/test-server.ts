import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import type { TestContext } from 'node:test';
import type { Express } from 'express';
import { jwtVerify } from 'jose';
import { createApp } from '../src/app.ts';
import type { AuthenticatedUser } from '../src/auth/authorization.ts';
import { openDatabase } from '../src/database.ts';
import { createTemporaryDatabasePath } from './temporary-database.ts';

export const testJwtSecret = 'book-my-event-test-signing-secret';

interface TestServer {
  origin: URL;
  database: DatabaseSync;
}

export function postJson(origin: URL, path: string, body: object, token?: string): Promise<Response> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (token) headers.set('Authorization', `Bearer ${token}`);

  return fetch(new URL(path, origin), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

export function seedTestUser(database: DatabaseSync, user: AuthenticatedUser): void {
  database.prepare(`
    INSERT INTO users (id, name, email, role, password_hash) VALUES (?, ?, ?, ?, ?)
  `).run(user.id, user.name, user.email, user.role, 'unused-test-password-hash');
}

export function verifyTestAccessToken(token: string) {
  return jwtVerify(token, new TextEncoder().encode(testJwtSecret), {
    algorithms: ['HS256'],
    issuer: 'book-my-event',
    audience: 'book-my-event',
  });
}

export async function withTestServer(
  context: TestContext,
  run: (testServer: TestServer) => Promise<void>,
  createApplication: (database: DatabaseSync) => Express = (database) => createApp({ database, jwtSecret: testJwtSecret }),
): Promise<void> {
  const database = openDatabase(createTemporaryDatabasePath(context));
  try {
    const server = createServer(createApplication(database));
    try {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');

      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const origin = new URL(`http://127.0.0.1:${address.port}`);
      await run({ origin, database });
    } finally {
      if (server.listening) {
        const closed = once(server, 'close');
        server.close();
        server.closeAllConnections();
        await closed;
      }
    }
  } finally {
    database.close();
  }
}
