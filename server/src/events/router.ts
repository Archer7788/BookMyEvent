import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router, type RequestHandler } from 'express';
import { sendApiError } from '../http-errors.ts';
import { readEventInput } from './validation.ts';

export function createEventsRouter(database: DatabaseSync, requireAdmin: RequestHandler): Router {
  const insertEvent = database.prepare(`
    INSERT INTO events (id, code, name, venue, category, starts_at, ticket_price_cents, seats_available)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const router = Router();
  router.post('/', requireAdmin, (request, response) => {
    const input = readEventInput(request.body);
    if ('error' in input) {
      sendApiError(response, 400, 'INVALID_REQUEST', input.error);
      return;
    }

    const id = randomUUID();
    const { ticketPriceCents, ...details } = input.value;
    insertEvent.run(
      id,
      details.code,
      details.name,
      details.venue,
      details.category,
      details.startsAt,
      ticketPriceCents,
      details.seatsAvailable,
    );

    response.status(201).json({ event: { id, ...details, ticketPrice: ticketPriceCents / 100 } });
  });

  return router;
}
