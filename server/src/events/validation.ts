export type EventDetails = {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPriceCents: number;
  seatsAvailable: number;
};

type EventInputResult = { value: EventDetails } | { error: string };

const timestampWithOffset = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

function readText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= maxLength ? trimmed : null;
}

function readTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = timestampWithOffset.exec(value);
  if (!match) return null;

  const calendarDate = match[1];
  const day = new Date(`${calendarDate}T00:00:00Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== calendarDate) return null;

  const startsAt = new Date(value);
  if (!Number.isFinite(startsAt.getTime())) return null;

  const utc = startsAt.toISOString();
  return utc.length === 24 ? utc : null;
}

function readPriceCents(value: unknown): number | null {
  if (typeof value !== 'number' || value < 0) return null;
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) && cents / 100 === value ? cents : null;
}

export function readEventInput(body: unknown): EventInputResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { error: 'Provide the event details as a JSON object.' };
  }

  const fields = body as Record<string, unknown>;
  const code = readText(fields.code, 60);
  const name = readText(fields.name, 160);
  const venue = readText(fields.venue, 160);
  const category = readText(fields.category, 60);
  if (!code || !name || !venue || !category) {
    return { error: 'Provide a code and category of up to 60 characters and a name and venue of up to 160 characters.' };
  }

  const startsAt = readTimestamp(fields.startsAt);
  if (!startsAt) return { error: 'Provide a valid ISO 8601 start date and time with a time zone offset.' };

  const ticketPriceCents = readPriceCents(fields.ticketPrice);
  if (ticketPriceCents === null) return { error: 'Provide a nonnegative ticket price with up to two decimal places.' };

  const seatsAvailable = fields.seatsAvailable;
  if (typeof seatsAvailable !== 'number' || !Number.isSafeInteger(seatsAvailable) || seatsAvailable < 0) {
    return { error: 'Provide a nonnegative whole number of available seats.' };
  }

  return { value: { code, name, venue, category, startsAt, ticketPriceCents, seatsAvailable } };
}
