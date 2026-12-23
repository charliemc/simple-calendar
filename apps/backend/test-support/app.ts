import type { Express } from 'express';

import { composeApp } from '#http-server/compose-app.js';
import { composeModules } from '#modules/compose-modules.js';
import { systemClock } from '#modules/shared/infrastructure/runtime/clock/system-clock/system-clock.js';
import { randomUuidIdGenerator } from '#modules/shared/infrastructure/runtime/id-generator/random-uuid-id-generator/random-uuid-id-generator.js';
import type { PostgresClient } from '#shared/database/postgres/postgres-client.js';

export interface TestAppDeps {
  postgres: PostgresClient;
}

export function composeTestApp({ postgres }: TestAppDeps): Express {
  return composeApp({
    healthChecks: [postgres],
    modules: composeModules({
      postgres,
      idGenerator: randomUuidIdGenerator,
      clock: systemClock,
      config: { jwt: { secret: 'a-test-secret-of-at-least-32-characters', expiresInHours: 8 } },
    }),
  });
}
