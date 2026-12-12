import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createTemporaryDatabasePath } from './temporary-database.ts';

test('the runtime can write to a file-backed SQLite database', (context) => {
  const filename = createTemporaryDatabasePath(context);

  const database = new DatabaseSync(filename);
  try {
    database.exec('CREATE TABLE smoke_check (id INTEGER PRIMARY KEY)');
  } finally {
    database.close();
  }

  assert.ok(statSync(filename).size > 0);
});
