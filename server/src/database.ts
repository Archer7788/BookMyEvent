import { DatabaseSync } from 'node:sqlite';

export function openDatabase(filename: string): DatabaseSync {
  return new DatabaseSync(filename);
}
