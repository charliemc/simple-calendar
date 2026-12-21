import type { Express } from 'express';

import { composeApp } from '#composition/composition-root.js';
import { randomUuidIdGenerator } from '#modules/shared/infrastructure/system/random-uuid-id-generator.js';
import type { Database } from '#shared/infrastructure/database/database.js';

export interface TestAppDeps {
  database: Database;
}

export function composeTestApp({ database }: TestAppDeps): Express {
  return composeApp({ database, idGenerator: randomUuidIdGenerator });
}
