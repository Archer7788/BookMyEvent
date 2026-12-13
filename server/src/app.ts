import { extname } from 'node:path';
import express, { type ErrorRequestHandler, type Express, type RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { createAuthGuards } from './auth/authorization.ts';
import { createAuthRouter } from './auth/router.ts';
import { createAccessTokenSigner } from './auth/token.ts';
import { createBookingRouters } from './bookings/router.ts';
import { initializeSchema } from './database.ts';
import { createEventsRouter } from './events/router.ts';
import { sendApiError } from './http-errors.ts';

interface AppOptions {
  database: DatabaseSync;
  jwtSecret: string;
  frontendDirectory?: string;
  frontendOrigin?: string;
}

const notFound: RequestHandler = (_request, response) => {
  sendApiError(response, 404, 'NOT_FOUND', 'This endpoint was not found.');
};

const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof URIError && 'status' in error && error.status === 400) {
    sendApiError(response, 400, 'INVALID_REQUEST', 'The request path contains invalid URL encoding.');
    return;
  }

  const type = typeof error === 'object' && error !== null && 'type' in error ? error.type : undefined;
  if (type === 'entity.parse.failed') {
    sendApiError(response, 400, 'INVALID_REQUEST', 'The request body must contain valid JSON.');
    return;
  }
  if (type === 'entity.too.large') {
    sendApiError(response, 413, 'PAYLOAD_TOO_LARGE', 'The request body exceeds 16 KB.');
    return;
  }
  if (type === 'charset.unsupported' || type === 'encoding.unsupported') {
    sendApiError(response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'The JSON request uses an unsupported charset or content encoding.');
    return;
  }

  console.error('API request failed.', error instanceof Error ? error.message : error);
  sendApiError(response, 500, 'INTERNAL_ERROR', 'The request could not be completed.');
};

export function createApp({ database, jwtSecret, frontendDirectory, frontendOrigin }: AppOptions): Express {
  const issueAccessToken = createAccessTokenSigner(jwtSecret);
  initializeSchema(database);
  const authGuards = createAuthGuards(database, jwtSecret);
  const { eventActions, bookings } = createBookingRouters(database, authGuards);

  const app = express();
  app.disable('x-powered-by');
  if (frontendOrigin) {
    app.use('/api', (request, response, next) => {
      response.vary('Origin');
      if (request.get('Origin') !== frontendOrigin) {
        next();
        return;
      }
      response.set('Access-Control-Allow-Origin', frontendOrigin);
      if (request.method === 'OPTIONS' && request.get('Access-Control-Request-Method')) {
        response.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
        response.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        response.status(204).end();
        return;
      }
      next();
    });
  }
  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/auth', createAuthRouter(database, issueAccessToken));
  app.use('/api/events', createEventsRouter(database, authGuards), eventActions);
  app.use('/api/bookings', bookings);

  if (frontendDirectory) {
    // Keep missing API routes and assets out of the React Router fallback.
    app.use('/api', notFound);
    app.use(express.static(frontendDirectory, { index: false, redirect: false }));
    app.use('/assets', notFound);
    app.get('/{*path}', (request, response, next) => {
      if (extname(request.path) || !request.accepts('html')) {
        next();
        return;
      }

      response.sendFile('index.html', { root: frontendDirectory, headers: { 'Cache-Control': 'no-cache' } });
    });
  }

  app.use(notFound);
  app.use(handleError);
  return app;
}
