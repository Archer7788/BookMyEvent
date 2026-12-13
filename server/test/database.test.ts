import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeSchema, openDatabase } from '../src/database.ts';
import { createTemporaryDatabasePath } from './temporary-database.ts';

test('saved records survive closing and reopening the database', (context) => {
  const filename = createTemporaryDatabasePath(context);

  const database = openDatabase(filename);
  try {
    database.exec('CREATE TABLE persistence_check (name TEXT NOT NULL)');
    database.prepare('INSERT INTO persistence_check (name) VALUES (?)').run('Community concert');
  } finally {
    database.close();
  }

  const reopenedDatabase = openDatabase(filename);
  try {
    const record = reopenedDatabase.prepare('SELECT name FROM persistence_check').get();
    assert.equal(record?.name, 'Community concert');
  } finally {
    reopenedDatabase.close();
  }
});

test('adds event deletion support to an existing database without losing events', (context) => {
  const database = openDatabase(createTemporaryDatabasePath(context));
  try {
    database.exec(`
      CREATE TABLE events (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL COLLATE NOCASE UNIQUE,
        name TEXT NOT NULL,
        venue TEXT NOT NULL,
        category TEXT NOT NULL,
        starts_at TEXT NOT NULL,
        ticket_price_cents INTEGER NOT NULL CHECK (ticket_price_cents >= 0),
        seats_available INTEGER NOT NULL CHECK (seats_available >= 0)
      ) STRICT;

      INSERT INTO events VALUES (
        'old-event', 'OLD-CONCERT', 'Existing Concert', 'Hall', 'concert', '2035-06-01T12:00:00.000Z', 2500, 40
      );
    `);

    initializeSchema(database);
    initializeSchema(database);

    const row = database.prepare('SELECT code, deleted_at, seats_available FROM events WHERE id = ?').get('old-event');
    assert.deepEqual({ ...row }, { code: 'OLD-CONCERT', deleted_at: null, seats_available: 40 });
  } finally {
    database.close();
  }
});

test('migrates an existing booking with its quantity and purchase total intact', (context) => {
  const database = openDatabase(createTemporaryDatabasePath(context));
  try {
    database.exec(`
      CREATE TABLE bookings (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        event_id TEXT NOT NULL,
        tickets INTEGER NOT NULL CHECK (tickets > 0),
        total_price_cents INTEGER NOT NULL CHECK (total_price_cents >= 0),
        booked_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled'))
      ) STRICT;
      INSERT INTO bookings (id, user_id, event_id, tickets, total_price_cents, booked_at)
      VALUES ('old-booking', 'owner', 'event', 4, 119980, '2035-06-01T12:00:00.000Z');
    `);

    initializeSchema(database);
    initializeSchema(database);

    const row = database.prepare('SELECT tickets, total_price_cents, released_tickets FROM bookings WHERE id = ?').get('old-booking');
    assert.deepEqual({ ...row }, { tickets: 4, total_price_cents: 119980, released_tickets: 0 });
  } finally {
    database.close();
  }
});
