import type { Express } from 'express';

import { composeApp } from '#composition/composition-root.js';
import type { Database } from '#shared/infrastructure/database/database.js';
import { randomUuidIdGenerator } from '#shared/infrastructure/system/random-uuid-id-generator.js';

export interface TestAppDeps {
  database: Database;
}

export function composeTestApp({ database }: TestAppDeps): Express {
  return composeApp({ database, idGenerator: randomUuidIdGenerator });
}
