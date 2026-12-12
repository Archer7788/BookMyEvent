import type { DatabaseSync } from 'node:sqlite';

export function openDatabase(_filename: string): DatabaseSync {
  throw new Error('Database initialization is not implemented yet');
}
