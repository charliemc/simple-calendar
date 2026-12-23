import {
  type IdentityModule,
  identityModuleBuilder,
} from '#modules/identity/infrastructure/identity-module.js';
import type { IdGenerator } from '#modules/shared/domain/ports/id-generator.js';
import type { PostgresDatabase } from '#shared/database/postgres/postgres-database.js';

export interface Modules {
  identity: IdentityModule;
}

export interface ModulesDeps {
  postgres: PostgresDatabase;
  idGenerator: IdGenerator;
}

export function composeModules({ postgres, idGenerator }: ModulesDeps): Modules {
  return {
    identity: identityModuleBuilder({ postgres, idGenerator }),
  };
}
