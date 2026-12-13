import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { maxTicketsPerAccountPerEvent } from '../../../shared/booking-limits.ts';
import type { AuthenticatedUser, AuthGuards } from '../auth/authorization.ts';
import { runInWriteTransaction } from '../database.ts';
import { sendApiError } from '../http-errors.ts';
import { eventColumns, serializeEvent, type EventRecord } from './event-record.ts';
import { readEventInput, readEventSearch } from './validation.ts';

type UpdateResult = { event: EventRecord } | { error: readonly [status: number, code: string, message: string] };

const upcomingEvents = `SELECT ${eventColumns} FROM events WHERE deleted_at IS NULL AND starts_at > :now`;
const startTimeOrder = 'ORDER BY starts_at ASC, id ASC';
const eventNotFound = [404, 'EVENT_NOT_FOUND', 'This event was not found.'] as const;
const duplicateCode = [409, 'EVENT_CODE_ALREADY_EXISTS', 'This event code is already in use.'] as const;

export function createEventsRouter(database: DatabaseSync, { requireUser, requireAdmin }: AuthGuards): Router {
  database.function('event_search_text', { deterministic: true }, (value) => {
    return typeof value === 'string' ? value.normalize('NFC').toLowerCase() : null;
  });

  const insertEvent = database.prepare(`
    INSERT INTO events (id, code, name, venue, category, starts_at, ticket_price_cents, seats_available)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (code) DO NOTHING
  `);
  const selectUpcomingEvents = database.prepare(`${upcomingEvents} ${startTimeOrder}`);
  const selectManagedEvents = database.prepare(`
    SELECT ${eventColumns} FROM events WHERE deleted_at IS NULL ${startTimeOrder}
  `);
  const searchUpcomingEvents = database.prepare(`
    ${upcomingEvents}
      AND (:name IS NULL OR instr(event_search_text(name), event_search_text(:name)) > 0)
      AND (:venue IS NULL OR instr(event_search_text(venue), event_search_text(:venue)) > 0)
      AND (:category IS NULL OR event_search_text(category) = event_search_text(:category))
      AND (:from IS NULL OR starts_at >= :from)
      AND (:to IS NULL OR starts_at <= :to)
      AND (:minPrice IS NULL OR ticket_price_cents >= :minPrice)
      AND (:maxPrice IS NULL OR ticket_price_cents <= :maxPrice)
      AND (:maxGroupUnitPrice IS NULL OR ticket_price_cents <= :maxGroupUnitPrice)
      AND (:groupSize IS NULL OR (
        seats_available >= :groupSize
        AND COALESCE((
          SELECT SUM(tickets - released_tickets) FROM bookings
          WHERE event_id = events.id AND user_id = :userId AND status = 'confirmed'
        ), 0) <= :ticketLimit - :groupSize
      ))
    ${startTimeOrder}
  `);
  const findActiveEvent = database.prepare(`SELECT ${eventColumns} FROM events WHERE id = ? AND deleted_at IS NULL`);
  const findConflictingCode = database.prepare('SELECT 1 FROM events WHERE code = ? AND id <> ?');
  const updateEvent = database.prepare(`
    UPDATE events SET code = ?, name = ?, venue = ?, category = ?, starts_at = ?, ticket_price_cents = ?
    WHERE id = ? AND deleted_at IS NULL
  `);
  const deleteEvent = database.prepare('UPDATE events SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL');

  const router = Router();
  router.get('/', requireUser, (_request, response) => {
    const events = selectUpcomingEvents.all({ ':now': new Date().toISOString() }) as EventRecord[];
    response.json({ events: events.map(serializeEvent) });
  });

  router.get('/manage', requireAdmin, (_request, response) => {
    const events = selectManagedEvents.all() as EventRecord[];
    response.json({ events: events.map(serializeEvent) });
  });

  router.get('/search', requireUser, (request, response) => {
    const filters = readEventSearch(request.query);
    if ('error' in filters) {
      sendApiError(response, 400, 'INVALID_REQUEST', filters.error);
      return;
    }

    const { name, venue, category, from, to, minPriceCents, maxPriceCents, groupSize, maxGroupUnitPriceCents } = filters.value;
    const events = searchUpcomingEvents.all({
      ':now': new Date().toISOString(),
      ':name': name,
      ':venue': venue,
      ':category': category,
      ':from': from,
      ':to': to,
      ':minPrice': minPriceCents,
      ':maxPrice': maxPriceCents,
      ':groupSize': groupSize,
      ':maxGroupUnitPrice': maxGroupUnitPriceCents,
      ':userId': (response.locals.user as AuthenticatedUser).id,
      ':ticketLimit': maxTicketsPerAccountPerEvent,
    }) as EventRecord[];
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
      sendApiError(response, ...duplicateCode);
      return;
    }

    response.status(201).json({ event: serializeEvent(event) });
  });

  router.put('/:id', requireAdmin, (request, response) => {
    const changes: unknown = request.body;
    if (typeof changes !== 'object' || changes === null || Array.isArray(changes)) {
      sendApiError(response, 400, 'INVALID_REQUEST', 'Provide the event details as a JSON object.');
      return;
    }

    const result = runInWriteTransaction<UpdateResult>(database, () => {
      const current = findActiveEvent.get(request.params.id) as EventRecord | undefined;
      if (!current) return { error: eventNotFound };

      // Seat counts change through booking, cancellation, and seat additions.
      const input = readEventInput(
        { ...serializeEvent(current), ...changes, seatsAvailable: current.seatsAvailable },
        current.category,
      );
      if ('error' in input) return { error: [400, 'INVALID_REQUEST', input.error] };

      const event = { id: current.id, ...input.value };
      if (findConflictingCode.get(event.code, event.id)) return { error: duplicateCode };

      updateEvent.run(event.code, event.name, event.venue, event.category, event.startsAt, event.ticketPriceCents, event.id);
      return { event };
    });

    if ('error' in result) {
      sendApiError(response, ...result.error);
      return;
    }
    response.json({ event: serializeEvent(result.event) });
  });

  router.delete('/:id', requireAdmin, (request, response) => {
    const { changes } = deleteEvent.run(new Date().toISOString(), request.params.id);
    if (changes === 0) {
      sendApiError(response, ...eventNotFound);
      return;
    }
    response.status(204).end();
  });

  return router;
}
