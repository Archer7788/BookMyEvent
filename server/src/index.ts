import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { createApp } from './app.ts';
import { openDatabase } from './database.ts';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) throw new Error('Set JWT_SECRET before starting the API.');

const port = Number(process.env.PORT ?? '3000');
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT must be an integer from 0 to 65535.');
}

const host = process.env.HOST ?? '127.0.0.1';
const databasePath = resolve(process.env.DATABASE_PATH ?? 'data/book-my-event.sqlite');
mkdirSync(dirname(databasePath), { recursive: true });

const database = openDatabase(databasePath);
const server = createServer(createApp({ database, jwtSecret }));
server.once('close', () => database.close());
process.once('SIGINT', () => server.close());
process.once('SIGTERM', () => server.close());

server.listen(port, host, () => {
  const address = server.address();
  if (address && typeof address === 'object') {
    console.log(`BookMyEvent API listening on port ${address.port}.`);
  }
});
