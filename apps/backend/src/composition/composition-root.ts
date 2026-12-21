import type { Express } from 'express';

import { authRouterBuilder } from '#modules/identity/infrastructure/http/auth-router.js';
import { identityModuleBuilder } from '#modules/identity/infrastructure/identity-module.js';
import type { IdGenerator } from '#modules/shared/domain/id-generator.js';
import type { Database } from '#shared/infrastructure/database/database.js';
import { createApp } from '#shared/infrastructure/http/create-app.js';

export interface AppDeps {
  database: Database;
  idGenerator: IdGenerator;
}

export function composeApp({ database, idGenerator }: AppDeps): Express {
  const identity = identityModuleBuilder({ database, idGenerator });

  return createApp({ database, routers: [authRouterBuilder(identity)] });
}
