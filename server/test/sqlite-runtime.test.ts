import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

test('the runtime can write to a file-backed SQLite database', (context) => {
  const directory = mkdtempSync(join(tmpdir(), 'book-my-event-runtime-'));
  const filename = join(directory, 'runtime.sqlite');
  context.after(() => {
    rmSync(filename, { force: true });
    rmdirSync(directory);
  });

  const database = new DatabaseSync(filename);
  try {
    database.exec('CREATE TABLE smoke_check (id INTEGER PRIMARY KEY)');
  } finally {
    database.close();
  }

  assert.ok(statSync(filename).size > 0);
});
