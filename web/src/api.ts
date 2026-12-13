export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
}

export interface Session {
  user: User;
  token: string;
}

export interface EventSummary {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  releasedTickets?: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
}

export interface BookingReceipt {
  booking: Booking;
  seatsAvailable: number;
}

export interface BookingHistoryEntry extends Booking {
  event: Pick<EventSummary, 'id' | 'code' | 'name' | 'venue' | 'category' | 'startsAt'> & { deleted: boolean };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: string;
  body?: object;
  token?: string;
  signal?: AbortSignal;
}

const apiOrigin = import.meta.env?.VITE_API_BASE_URL?.replace(/\/+$/, '') ?? '';

export async function requestJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
  if (options.body) headers.set('Content-Type', 'application/json');

  const response = await fetch(apiOrigin + path, {
    method: options.method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const error = payload?.error;
    throw new ApiError(
      response.status,
      typeof error?.code === 'string' ? error.code : 'REQUEST_FAILED',
      typeof error?.message === 'string' ? error.message : 'The request could not be completed.',
      error?.details && typeof error.details === 'object' ? error.details : undefined,
    );
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function requestErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Could not reach BookMyEvent. Please try again.';
}
