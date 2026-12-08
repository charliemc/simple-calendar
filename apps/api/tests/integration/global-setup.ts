import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import { testDatabaseUrl } from './test-database.js';

export default async function setup(): Promise<void> {
  const options = {
    databaseUrl: testDatabaseUrl(),
    dir: fileURLToPath(new URL('../../migrations', import.meta.url)),
    migrationsTable: 'pgmigrations',
    log: () => {},
  };

  // Rebuild from scratch so every run proves the migrations apply (and revert) cleanly.
  await runner({ ...options, direction: 'down', count: Infinity });
  await runner({ ...options, direction: 'up' });
}
