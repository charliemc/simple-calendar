import type { Express } from 'express';

import type { Modules } from '#modules/compose-modules.js';
import { authRouterBuilder } from '#modules/identity/infrastructure/http/auth-router.js';
import type { Database } from '#shared/database/database.js';

import { createApp } from './create-app.js';

export interface AppDeps {
  database: Database;
  modules: Modules;
}

export function composeApp({ database, modules }: AppDeps): Express {
  return createApp({ database, routers: [authRouterBuilder(modules.identity)] });
}
