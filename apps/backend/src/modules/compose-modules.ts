import {
  type IdentityModule,
  identityModuleBuilder,
} from '#modules/identity/infrastructure/identity-module.js';
import { randomUuidIdGenerator } from '#modules/shared/infrastructure/system/random-uuid-id-generator.js';
import type { Database } from '#shared/database/database.js';

export interface Modules {
  identity: IdentityModule;
}

export interface ModulesDeps {
  database: Database;
}

export function composeModules({ database }: ModulesDeps): Modules {
  const idGenerator = randomUuidIdGenerator;

  return {
    identity: identityModuleBuilder({ database, idGenerator }),
  };
}
