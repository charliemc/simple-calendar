import { composeApp } from './composition/composition-root.js';
import { randomUuidIdGenerator } from './modules/shared/infrastructure/system/random-uuid-id-generator.js';
import { loadEnv } from './shared/infrastructure/config/env.js';
import { pgDatabaseBuilder } from './shared/infrastructure/database/pg-database.js';
import { createPool } from './shared/infrastructure/database/pool.js';

const env = loadEnv(process.env);
const pool = createPool(env.DATABASE_URL);
const app = composeApp({
  database: pgDatabaseBuilder({ pool }),
  idGenerator: randomUuidIdGenerator,
});

const server = app.listen(env.PORT, (error) => {
  if (error) throw error;
  console.log(`API listening on port ${env.PORT}`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.log(`${signal} received, shutting down`);
  server.close(async (error) => {
    await pool.end();
    process.exit(error ? 1 : 0);
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
