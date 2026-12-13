import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from '../auth/password.ts';
import { createBookingService } from '../bookings/service.ts';
import { runInWriteTransaction } from '../database.ts';

export const demoAdmin = { email: 'admin@gmail.com', password: 'admin123' };

// Sample listings use relative dates so the same walkthrough works on judging day.
const events = [
  { code: 'JAZZ', name: 'Bengaluru Jazz After Dark', venue: 'Indiranagar Arts Centre, Bengaluru', category: 'concert', days: 3, price: 299.95, seats: 50 },
  { code: 'DERBY', name: 'Mumbai Football Derby', venue: 'Andheri Sports Ground, Mumbai', category: 'sports', days: 4, price: 450, seats: 80 },
  { code: 'PUPPET', name: 'Shadow Puppet Theatre Matinee', venue: 'Mylapore Cultural Hall, Chennai', category: 'theatre', days: 5, price: 350, seats: 4 },
  { code: 'DESIGN', name: 'Pune Product Design Summit', venue: 'Shivajinagar Conference Centre, Pune', category: 'conference', days: 7, price: 1200, seats: 140 },
  { code: 'FOOD', name: 'Kochi Street Food Festival', venue: 'Fort Kochi Waterfront, Kochi', category: 'festival', days: 9, price: 0, seats: 150 },
  { code: 'CLAY', name: 'Pottery for Beginners', venue: 'Jubilee Hills Clay Studio, Hyderabad', category: 'other', days: 10, price: 499, seats: 2 },
  { code: 'COMEDY', name: 'Delhi Stand-Up Showcase', venue: 'Hauz Khas Studio Theatre, New Delhi', category: 'theatre', days: 12, price: 699, seats: 0 },
  { code: 'INDIE', name: 'Jaipur Indie Music Night', venue: 'Civil Lines Courtyard, Jaipur', category: 'concert', days: 15, price: 950, seats: 42 },
  { code: 'RUN', name: 'Bengaluru Sunrise 5K', venue: 'Cubbon Park, Bengaluru', category: 'sports', days: 18, price: 250, seats: 200 },
  { code: 'BOOKS', name: 'Kolkata Book and Zine Fair', venue: 'College Street Exhibition Hall, Kolkata', category: 'festival', days: 21, price: 150, seats: 95 },
];

function insertDemoEvents(database: DatabaseSync): Map<string, string> {
  const eventIds = new Map<string, string>();
  const insertEvent = database.prepare(`
    INSERT INTO events (id, code, name, venue, category, starts_at, ticket_price_cents, seats_available)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const today = new Date();
  for (const event of events) {
    const id = randomUUID();
    const hour = event.code === 'RUN' ? 1 : 13;
    const startsAt = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + event.days, hour)).toISOString();
    insertEvent.run(id, `DEMO-${event.code}`, event.name, event.venue, event.category, startsAt, Math.round(event.price * 100), event.seats);
    eventIds.set(event.code, id);
  }
  return eventIds;
}

export function seedPublicEventCatalog(database: DatabaseSync): void {
  runInWriteTransaction(database, () => {
    if (!database.prepare('SELECT 1 FROM events LIMIT 1').get()) {
      insertDemoEvents(database);
    }
  });
}

export async function seedJudgingDemo(database: DatabaseSync): Promise<void> {
  const passwordHash = await hashPassword(demoAdmin.password);
  const adminId = randomUUID();
  const eventIds = runInWriteTransaction(database, () => {
    database.prepare("INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'admin')")
      .run(adminId, 'Demo Admin', demoAdmin.email, passwordHash);

    return insertDemoEvents(database);
  });

  const bookingService = createBookingService(database);
  for (const [code, tickets] of [['JAZZ', 4], ['DERBY', 8]] as const) {
    const id = eventIds.get(code);
    const result = id ? bookingService.book(id, adminId, tickets) : null;
    if (!result || !('value' in result)) throw new Error(`Could not create the demo booking for ${code}.`);
  }
}
