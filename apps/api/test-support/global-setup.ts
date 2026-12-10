import { join } from 'node:path';

import { runner } from 'node-pg-migrate';

import { testDatabaseUrl } from './test-database.js';

export default async function setup(): Promise<void> {
  const options = {
    databaseUrl: testDatabaseUrl(),
    dir: join(import.meta.dirname, '../migrations'),
    migrationsTable: 'pgmigrations',
    log: () => {},
  };

  // Apply, revert and reapply so every run, including one on a fresh database, proves the
  // migrations apply and revert cleanly.
  await runner({ ...options, direction: 'up' });
  await runner({ ...options, direction: 'down', count: Infinity });
  await runner({ ...options, direction: 'up' });
}
