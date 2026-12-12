import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import type { TestContext } from 'node:test';
import type { Express } from 'express';
import { jwtVerify } from 'jose';
import { createApp } from '../src/app.ts';
import type { AuthenticatedUser } from '../src/auth/authorization.ts';
import { createAccessTokenSigner } from '../src/auth/token.ts';
import { openDatabase } from '../src/database.ts';
import { createTemporaryDatabasePath } from './temporary-database.ts';

export const testJwtSecret = 'book-my-event-test-signing-secret';
export const issueTestAccessToken = createAccessTokenSigner(testJwtSecret);
export const testUsers = {
  admin: { id: 'admin-id', name: 'Event Admin', email: 'admin@example.com', role: 'admin' },
  member: { id: 'member-id', name: 'Regular User', email: 'member@example.com', role: 'user' },
} satisfies Record<string, AuthenticatedUser>;

export interface TestServer {
  origin: URL;
  database: DatabaseSync;
  filename: string;
}

export function getWithToken(origin: URL, path: string, token: string): Promise<Response> {
  return fetch(new URL(path, origin), { headers: { Authorization: `Bearer ${token}` } });
}

export function sendJson(
  origin: URL,
  path: string,
  method: 'POST' | 'PUT',
  body: object,
  token?: string,
): Promise<Response> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (token) headers.set('Authorization', `Bearer ${token}`);

  return fetch(new URL(path, origin), {
    method,
    headers,
    body: JSON.stringify(body),
  });
}

export function postJson(origin: URL, path: string, body: object, token?: string): Promise<Response> {
  return sendJson(origin, path, 'POST', body, token);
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
  const filename = createTemporaryDatabasePath(context);
  const database = openDatabase(filename);
  try {
    const server = createServer(createApplication(database));
    try {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');

      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const origin = new URL(`http://127.0.0.1:${address.port}`);
      await run({ origin, database, filename });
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
