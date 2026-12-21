import type { Express } from 'express';

import { composeApp } from '#http-server/compose-app.js';
import { randomUuidIdGenerator } from '#modules/shared/infrastructure/system/random-uuid-id-generator.js';
import type { Database } from '#shared/database/database.js';

export interface TestAppDeps {
  database: Database;
}

export function composeTestApp({ database }: TestAppDeps): Express {
  return composeApp({ database, idGenerator: randomUuidIdGenerator });
}
