import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { sendApiError } from '../http-errors.ts';
import type { AuthenticatedUser } from './authorization.ts';
import { hashPassword, verifyPassword } from './password.ts';

interface Credentials {
  email: string;
  password: string;
}

interface RegistrationInput extends Credentials {
  name: string;
}

type StoredUser = AuthenticatedUser & {
  password_hash: string;
};

function isJsonObject(body: unknown): body is Record<string, unknown> {
  return typeof body === 'object' && body !== null && !Array.isArray(body);
}

function readCredentials(body: unknown): Credentials | null {
  if (!isJsonObject(body) || typeof body.email !== 'string' || typeof body.password !== 'string') return null;

  const email = body.email.trim().toLowerCase();
  const password = body.password;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (password.length === 0 || Buffer.byteLength(password, 'utf8') > 1024) return null;

  return { email, password };
}

function readRegistrationInput(body: unknown): RegistrationInput | null {
  if (!isJsonObject(body) || typeof body.name !== 'string') return null;

  const name = body.name.trim();
  const credentials = readCredentials(body);
  if (!credentials || name.length === 0 || name.length > 100 || credentials.password.length < 8) return null;

  return { name, ...credentials };
}

export function createAuthRouter(
  database: DatabaseSync,
  issueAccessToken: (userId: string) => Promise<string>,
): Router {
  const router = Router();
  const insertUser = database.prepare(`
    INSERT INTO users (id, name, email, password_hash)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (email) DO NOTHING
    RETURNING id, name, email, role
  `);
  const findUserByEmail = database.prepare(`
    SELECT id, name, email, role, password_hash FROM users WHERE email = ?
  `);

  router.post('/register', async (request, response) => {
    const input = readRegistrationInput(request.body);
    if (!input) {
      sendApiError(
        response,
        400,
        'INVALID_REQUEST',
        'Enter a name of up to 100 characters, a valid email address, and a password of at least 8 characters.',
      );
      return;
    }

    const id = randomUUID();
    const passwordHash = await hashPassword(input.password);
    const token = await issueAccessToken(id);
    const user = insertUser.get(id, input.name, input.email, passwordHash);

    if (!user) {
      sendApiError(response, 409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.');
      return;
    }

    response.status(201).json({ user, token });
  });

  router.post('/login', async (request, response) => {
    const credentials = readCredentials(request.body);
    if (!credentials) {
      sendApiError(response, 400, 'INVALID_REQUEST', 'Enter a valid email address and password.');
      return;
    }

    const storedUser = findUserByEmail.get(credentials.email) as StoredUser | undefined;
    const matches = await verifyPassword(credentials.password, storedUser?.password_hash);
    if (!storedUser || !matches) {
      sendApiError(response, 401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
      return;
    }

    const { id, name, email, role } = storedUser;
    const token = await issueAccessToken(id);
    response.status(200).json({ user: { id, name, email, role }, token });
  });

  return router;
}
