import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type { AuthGuards } from '../auth/authorization.ts';
import { sendApiError } from '../http-errors.ts';
import { readEventInput, type EventDetails } from './validation.ts';

type EventRecord = EventDetails & { id: string };

function serializeEvent({ ticketPriceCents, ...event }: EventRecord) {
  return { ...event, ticketPrice: ticketPriceCents / 100 };
}

export function createEventsRouter(database: DatabaseSync, { requireUser, requireAdmin }: AuthGuards): Router {
  const insertEvent = database.prepare(`
    INSERT INTO events (id, code, name, venue, category, starts_at, ticket_price_cents, seats_available)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (code) DO NOTHING
  `);
  const selectUpcomingEvents = database.prepare(`
    SELECT id, code, name, venue, category, starts_at AS startsAt,
           ticket_price_cents AS ticketPriceCents, seats_available AS seatsAvailable
    FROM events
    WHERE starts_at > ?
    ORDER BY starts_at ASC, id ASC
  `);

  const router = Router();
  router.get('/', requireUser, (_request, response) => {
    const events = selectUpcomingEvents.all(new Date().toISOString()) as EventRecord[];
    response.json({ events: events.map(serializeEvent) });
  });

  router.post('/', requireAdmin, (request, response) => {
    const input = readEventInput(request.body);
    if ('error' in input) {
      sendApiError(response, 400, 'INVALID_REQUEST', input.error);
      return;
    }

    const event = { id: randomUUID(), ...input.value };
    const { changes } = insertEvent.run(
      event.id,
      event.code,
      event.name,
      event.venue,
      event.category,
      event.startsAt,
      event.ticketPriceCents,
      event.seatsAvailable,
    );

    if (changes === 0) {
      sendApiError(response, 409, 'EVENT_CODE_ALREADY_EXISTS', 'This event code is already in use.');
      return;
    }

    response.status(201).json({ event: serializeEvent(event) });
  });

  return router;
}
