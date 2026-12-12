import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { sendApiError } from '../http-errors.ts';
import { hashPassword } from './password.ts';

interface RegistrationInput {
  name: string;
  email: string;
  password: string;
}

function readRegistrationInput(body: unknown): RegistrationInput | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;

  const value = body as Record<string, unknown>;
  if (typeof value.name !== 'string' || typeof value.email !== 'string' || typeof value.password !== 'string') {
    return null;
  }

  const name = value.name.trim();
  const email = value.email.trim().toLowerCase();
  const password = value.password;

  if (name.length === 0 || name.length > 100) return null;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 1024) return null;

  return { name, email, password };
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

  return router;
}
