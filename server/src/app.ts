import express, { type Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';

interface AppOptions {
  database: DatabaseSync;
  jwtSecret: string;
}

export function createApp(_options: AppOptions): Express {
  return express();
}
