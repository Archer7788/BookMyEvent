import type { DatabaseSync } from 'node:sqlite';
import { Router, type Response } from 'express';
import { ticketLimitMessage } from '../../../shared/booking-limits.ts';
import type { AuthenticatedUser, AuthGuards } from '../auth/authorization.ts';
import { serializeEvent } from '../events/event-record.ts';
import { readPriceCents } from '../events/validation.ts';
import { sendApiError } from '../http-errors.ts';
import { createBookingService, type BookingFailure } from './service.ts';

const failureResponses: Record<BookingFailure, readonly [status: number, message: string]> = {
  EVENT_NOT_FOUND: [404, 'This event was not found.'],
  EVENT_STARTED: [409, 'This event has already started.'],
  TICKET_LIMIT_EXCEEDED: [409, ticketLimitMessage],
  INSUFFICIENT_SEATS: [409, 'The event does not have enough seats available.'],
  BOOKING_TOTAL_TOO_LARGE: [409, 'The total price exceeds the supported limit.'],
  SEAT_LIMIT_EXCEEDED: [409, 'Adding these seats would exceed the supported capacity.'],
  BOOKING_NOT_FOUND: [404, 'This booking was not found.'],
  FORBIDDEN: [403, 'Only the booking owner can cancel it.'],
  BOOKING_CHANGED: [409, 'This booking has changed. Review the current ticket count and try again.'],
  INVALID_RELEASE_COUNT: [400, 'Release at least one ticket and keep at least one ticket in the booking.'],
  BOOKING_ALREADY_CANCELLED: [409, 'This booking has already been cancelled.'],
};

function sendBookingFailure(response: Response, code: BookingFailure): void {
  const [status, message] = failureResponses[code];
  sendApiError(response, status, code, message);
}

function readCount(body: unknown, field: 'tickets' | 'seats' | 'expectedTickets'): number | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const value = (body as Record<string, unknown>)[field];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 ? value : null;
}

function currentUserId(response: Response): string {
  return (response.locals.user as AuthenticatedUser).id;
}

export function createBookingRouters(database: DatabaseSync, { requireUser, requireAdmin }: AuthGuards) {
  const service = createBookingService(database);
  const eventActions = Router();
  const bookings = Router();

  eventActions.post('/:id/book', requireUser, (request, response) => {
    const tickets = readCount(request.body, 'tickets');
    if (tickets === null) {
      sendApiError(response, 400, 'INVALID_TICKET_COUNT', 'Enter a whole number of tickets of at least one.');
      return;
    }

    const expectedTicketPrice: unknown = request.body.expectedTicketPrice;
    const expectedPriceCents = expectedTicketPrice === undefined ? undefined : readPriceCents(expectedTicketPrice);
    if (expectedPriceCents === null) {
      sendApiError(response, 400, 'INVALID_REQUEST', 'Provide a valid expected ticket price.');
      return;
    }

    const result = service.book(request.params.id, currentUserId(response), tickets, expectedPriceCents);
    if ('currentTicketPrice' in result) {
      sendApiError(response, 409, 'PRICE_CHANGED', 'The ticket price has changed. Review the new total before confirming.', result);
      return;
    }
    if ('error' in result) {
      sendBookingFailure(response, result.error);
      return;
    }
    response.status(201).json(result.value);
  });

  eventActions.post('/:id/add-seats', requireAdmin, (request, response) => {
    const seats = readCount(request.body, 'seats');
    if (seats === null) {
      sendApiError(response, 400, 'INVALID_SEAT_COUNT', 'Enter a whole number of seats of at least one.');
      return;
    }

    const result = service.addSeats(request.params.id, seats);
    if ('error' in result) {
      sendBookingFailure(response, result.error);
      return;
    }
    response.json({ event: serializeEvent(result.value) });
  });

  bookings.get('/me', requireUser, (_request, response) => {
    response.json({ bookings: service.list(currentUserId(response)) });
  });

  bookings.post('/:id/cancel', requireUser, (request, response) => {
    const result = service.cancel(request.params.id, currentUserId(response));
    if ('error' in result) {
      sendBookingFailure(response, result.error);
      return;
    }
    response.json(result.value);
  });

  bookings.post('/:id/release', requireUser, (request, response) => {
    const tickets = readCount(request.body, 'tickets');
    const expectedTickets = readCount(request.body, 'expectedTickets');
    if (tickets === null || expectedTickets === null) {
      sendBookingFailure(response, 'INVALID_RELEASE_COUNT');
      return;
    }

    const result = service.cancel(request.params.id, currentUserId(response), { tickets, expectedTickets });
    if ('error' in result) {
      sendBookingFailure(response, result.error);
      return;
    }
    response.json(result.value);
  });

  return { eventActions, bookings };
}
