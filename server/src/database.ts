import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(filename: string): DatabaseSync {
  const database = new DatabaseSync(filename);
  database.exec('PRAGMA busy_timeout = 5000');
  return database;
}

export function openConfiguredDatabase(): DatabaseSync {
  const filename = resolve(process.env.DATABASE_PATH ?? 'data/book-my-event.sqlite');
  mkdirSync(dirname(filename), { recursive: true });
  return openDatabase(filename);
}

export function runInWriteTransaction<T>(database: DatabaseSync, operation: () => T): T {
  // Take the write lock before reading rows that the transaction will update.
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

export function initializeSchema(database: DatabaseSync): void {
  runInWriteTransaction(database, () => {
    database.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'))
      ) STRICT;

      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL COLLATE NOCASE UNIQUE,
        name TEXT NOT NULL,
        venue TEXT NOT NULL,
        category TEXT NOT NULL,
        starts_at TEXT NOT NULL,
        ticket_price_cents INTEGER NOT NULL CHECK (ticket_price_cents >= 0),
        seats_available INTEGER NOT NULL CHECK (seats_available >= 0),
        deleted_at TEXT
      ) STRICT;

      CREATE INDEX IF NOT EXISTS events_by_start_time ON events (starts_at, id);

      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users (id),
        event_id TEXT NOT NULL REFERENCES events (id),
        tickets INTEGER NOT NULL CHECK (tickets > 0),
        total_price_cents INTEGER NOT NULL CHECK (total_price_cents >= 0),
        booked_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
        released_tickets INTEGER NOT NULL DEFAULT 0 CHECK (released_tickets >= 0 AND released_tickets < tickets)
      ) STRICT;

      CREATE INDEX IF NOT EXISTS bookings_by_user_and_date ON bookings (user_id, booked_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS bookings_by_event_and_status ON bookings (event_id, status);
    `);

    const eventColumns = database.prepare('PRAGMA table_info(events)').all();
    if (!eventColumns.some((column) => column.name === 'deleted_at')) {
      database.exec('ALTER TABLE events ADD COLUMN deleted_at TEXT');
    }
    const bookingColumns = database.prepare('PRAGMA table_info(bookings)').all();
    if (!bookingColumns.some((column) => column.name === 'released_tickets')) {
      database.exec(`
        ALTER TABLE bookings ADD COLUMN released_tickets INTEGER NOT NULL DEFAULT 0
        CHECK (released_tickets >= 0 AND released_tickets < tickets)
      `);
    }
  });
}
