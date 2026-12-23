import {
  type IdentityModule,
  identityModuleBuilder,
  type IdentityModuleConfig,
} from '#modules/identity/infrastructure/identity-module.js';
import type { Clock } from '#modules/shared/domain/ports/clock.js';
import type { IdGenerator } from '#modules/shared/domain/ports/id-generator.js';
import type { PostgresDatabase } from '#shared/database/postgres/postgres-database.js';

export interface Modules {
  identity: IdentityModule;
}

export interface ModulesDeps {
  postgres: PostgresDatabase;
  idGenerator: IdGenerator;
  clock: Clock;
  config: IdentityModuleConfig;
}

export function composeModules({ postgres, idGenerator, clock, config }: ModulesDeps): Modules {
  return {
    identity: identityModuleBuilder({ postgres, idGenerator, clock, config }),
  };
}
