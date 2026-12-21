import { composeModules } from '#modules/compose-modules.js';
import { loadEnv } from '#shared/config/env.js';
import { pgDatabaseBuilder } from '#shared/database/pg-database.js';
import { createPool } from '#shared/database/pool.js';

import { composeApp } from './compose-app.js';

const env = loadEnv(process.env);
const pool = createPool(env.DATABASE_URL);
const database = pgDatabaseBuilder({ pool });
const app = composeApp({ database, modules: composeModules({ database }) });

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
