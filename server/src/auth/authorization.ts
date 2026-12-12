import type { DatabaseSync } from 'node:sqlite';
import type { RequestHandler } from 'express';
import { sendApiError } from '../http-errors.ts';
import { createAccessTokenVerifier } from './token.ts';

export type AuthenticatedUser = {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
};

export interface AuthGuards {
  requireUser: RequestHandler;
  requireAdmin: RequestHandler;
}

export function createAuthGuards(database: DatabaseSync, jwtSecret: string): AuthGuards {
  const verifyAccessToken = createAccessTokenVerifier(jwtSecret);
  const findUserById = database.prepare('SELECT id, name, email, role FROM users WHERE id = ?');

  const requireAccess = (adminOnly: boolean): RequestHandler => {
    return async (request, response, next) => {
      const token = request.get('Authorization')?.match(/^Bearer +(\S+)$/i)?.[1];
      const userId = token ? await verifyAccessToken(token) : null;
      const user = userId ? findUserById.get(userId) as AuthenticatedUser | undefined : undefined;

      if (!user) {
        response.set('WWW-Authenticate', 'Bearer');
        sendApiError(response, 401, 'UNAUTHORIZED', 'A valid bearer token is required.');
        return;
      }

      if (adminOnly && user.role !== 'admin') {
        sendApiError(response, 403, 'FORBIDDEN', 'Administrator access is required.');
        return;
      }

      response.locals.user = user;
      next();
    };
  };

  return { requireUser: requireAccess(false), requireAdmin: requireAccess(true) };
}
