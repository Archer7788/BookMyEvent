import { initializeSchema, openConfiguredDatabase } from '../database.ts';

function main(args: string[]): void {
  const email = args[0]?.trim().toLowerCase();
  if (args.length !== 1 || !email) {
    console.error('Usage: npm run admin:grant -- <email>');
    process.exitCode = 1;
    return;
  }

  const database = openConfiguredDatabase();
  try {
    initializeSchema(database);
    const account = database.prepare(`
      UPDATE users SET role = 'admin' WHERE email = ? RETURNING email
    `).get(email);
    if (!account) {
      console.error('No registered account found for that email.');
      process.exitCode = 1;
      return;
    }

    console.log(`Administrator access enabled for ${account.email}.`);
  } finally {
    database.close();
  }
}

main(process.argv.slice(2));
