import type { Express } from 'express';

import type { Database } from '#shared/infrastructure/database/database.js';
import { createApp } from '#shared/infrastructure/http/create-app.js';

export interface AppDeps {
  database: Database;
}

export function composeApp({ database }: AppDeps): Express {
  return createApp({ database, routers: [] });
}
