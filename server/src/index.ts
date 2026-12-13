import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { openConfiguredDatabase } from './database.ts';
import { seedPublicEventCatalog } from './demo/seed.ts';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) throw new Error('Set JWT_SECRET before starting the API.');

const port = Number(process.env.PORT ?? '3000');
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT must be an integer from 0 to 65535.');
}

const host = process.env.HOST ?? '127.0.0.1';
const frontendDirectory = existsSync(new URL('../../web/dist/index.html', import.meta.url))
  ? fileURLToPath(new URL('../../web/dist/', import.meta.url))
  : undefined;

const database = openConfiguredDatabase();
const frontendOrigin = process.env.FRONTEND_ORIGIN;
const server = createServer(createApp({ database, jwtSecret, frontendDirectory, frontendOrigin }));
if (process.env.SEED_DEMO_EVENTS === '1') seedPublicEventCatalog(database);
server.once('close', () => database.close());
process.once('SIGINT', () => server.close());
process.once('SIGTERM', () => server.close());

server.listen(port, host, () => {
  const address = server.address();
  if (address && typeof address === 'object') {
    console.log(`BookMyEvent ${frontendDirectory ? 'app' : 'API'} listening on port ${address.port}.`);
    if (!frontendDirectory) console.log('Run npm run build and restart to serve the website.');
  }
});
