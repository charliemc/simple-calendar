import type { Express } from 'express';

import { composeApp } from '#http-server/compose-app.js';
import { composeModules, type ModulesDeps } from '#modules/compose-modules.js';
import { randomUuidIdGenerator } from '#modules/shared/infrastructure/system/random-uuid-id-generator/random-uuid-id-generator.js';
import type { PostgresClient } from '#shared/database/postgres/postgres-client.js';

export interface TestAppDeps extends Partial<ModulesDeps> {
  postgres: PostgresClient;
}

export function composeTestApp({ postgres, ...overrides }: TestAppDeps): Express {
  return composeApp({
    healthChecks: [postgres],
    modules: composeModules({ postgres, idGenerator: randomUuidIdGenerator, ...overrides }),
  });
}
