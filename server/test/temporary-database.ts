import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';

export function createTemporaryDatabasePath(context: TestContext): string {
  const directory = mkdtempSync(join(tmpdir(), 'book-my-event-'));
  const filename = join(directory, 'test.sqlite');

  context.after(() => {
    rmSync(filename, { force: true });
    rmdirSync(directory);
  });

  return filename;
}
