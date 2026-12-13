import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../app.ts';
import { openDatabase } from '../database.ts';
import { seedJudgingDemo } from './seed.ts';

const directory = mkdtempSync(join(tmpdir(), 'book-my-event-demo-'));
const databasePath = join(directory, 'demo.sqlite');
const database = openDatabase(databasePath);

process.once('exit', () => {
  database.close();
  rmSync(databasePath, { force: true });
  rmdirSync(directory);
});

const frontendDirectory = fileURLToPath(new URL('../../../web/dist/', import.meta.url));
const app = createApp({ database, jwtSecret: randomBytes(32).toString('hex'), frontendDirectory });
await seedJudgingDemo(database);

const server = createServer(app);
process.once('SIGINT', () => server.close());
process.once('SIGTERM', () => server.close());

// The published demo login is usable only by this local, disposable server.
server.listen(3001, '127.0.0.1', () => {
  console.log('BookMyEvent demo is ready at http://127.0.0.1:3001.');
});
