import type { DatabaseSync } from 'node:sqlite';
import type { RequestHandler } from 'express';
import { sendApiError } from '../http-errors.ts';

interface AuthGuards {
  requireUser: RequestHandler;
  requireAdmin: RequestHandler;
}

export function createAuthGuards(_database: DatabaseSync, _jwtSecret: string): AuthGuards {
  const unavailable: RequestHandler = (_request, response) => {
    sendApiError(response, 501, 'NOT_IMPLEMENTED', 'Authorization is not implemented yet.');
  };

  return { requireUser: unavailable, requireAdmin: unavailable };
}
