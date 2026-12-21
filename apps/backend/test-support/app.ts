import type { Express } from 'express';

import { composeApp } from '#http-server/compose-app.js';
import { composeModules } from '#modules/compose-modules.js';
import type { Database } from '#shared/database/database.js';

export interface TestAppDeps {
  database: Database;
}

export function composeTestApp({ database }: TestAppDeps): Express {
  return composeApp({ database, modules: composeModules({ database }) });
}
