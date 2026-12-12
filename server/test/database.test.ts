import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openDatabase } from '../src/database.ts';

test('saved records survive closing and reopening the database', (context) => {
  const directory = mkdtempSync(join(tmpdir(), 'book-my-event-persistence-'));
  const filename = join(directory, 'events.sqlite');
  context.after(() => {
    rmSync(filename, { force: true });
    rmdirSync(directory);
  });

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
