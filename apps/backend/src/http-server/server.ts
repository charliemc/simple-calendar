import { composeModules } from '#modules/compose-modules.js';
import { systemClock } from '#modules/shared/infrastructure/runtime/clock/system-clock/system-clock.js';
import { randomUuidIdGenerator } from '#modules/shared/infrastructure/runtime/id-generator/random-uuid-id-generator/random-uuid-id-generator.js';
import { loadEnv } from '#shared/config/env.js';
import { postgresClientBuilder } from '#shared/database/postgres/postgres-client.js';

import { composeApp } from './compose-app.js';

const env = loadEnv(process.env);
const postgres = postgresClientBuilder({ config: { url: env.DATABASE_URL } });
const modules = composeModules({
  postgres,
  idGenerator: randomUuidIdGenerator,
  clock: systemClock,
  config: { jwt: { secret: env.JWT_SECRET, expiresInHours: env.JWT_EXPIRES_IN_HOURS } },
});
const app = composeApp({ healthChecks: [postgres], modules });

const server = app.listen(env.PORT, (error) => {
  if (error) throw error;
  console.log(`API listening on port ${env.PORT}`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.log(`${signal} received, shutting down`);
  server.close(async (error) => {
    await postgres.close();
    process.exit(error ? 1 : 0);
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
