import type { Express } from 'express';

import { composeApp } from '#http-server/compose-app.js';
import { composeModules } from '#modules/compose-modules.js';
import type { PostgresClient } from '#shared/database/postgres/postgres-client.js';

export interface TestAppDeps {
  postgres: PostgresClient;
}

export function composeTestApp({ postgres }: TestAppDeps): Express {
  return composeApp({
    healthChecks: [postgres],
    modules: composeModules({ database: postgres }),
  });
}
