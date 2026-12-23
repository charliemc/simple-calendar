import {
  type AuthenticateProfessional,
  authenticateProfessionalBuilder,
} from '#modules/identity/application/commands/authenticate-professional.js';
import {
  type RegisterProfessional,
  registerProfessionalBuilder,
} from '#modules/identity/application/commands/register-professional.js';
import type { Clock } from '#modules/shared/domain/ports/clock.js';
import type { IdGenerator } from '#modules/shared/domain/ports/id-generator.js';
import type { PostgresDatabase } from '#shared/database/postgres/postgres-database.js';

import { argon2PasswordHasherBuilder } from './crypto/password-hasher/argon2-password-hasher/argon2-password-hasher.js';
import {
  joseTokenServiceBuilder,
  type JoseTokenServiceConfig,
} from './crypto/token-service/jose-token-service/jose-token-service.js';
import { pgProfessionalRepositoryBuilder } from './persistence/professional-repository/pg-professional-repository/pg-professional-repository.js';

export interface IdentityModule {
  registerProfessional: RegisterProfessional;
  authenticateProfessional: AuthenticateProfessional;
}

export interface IdentityModuleConfig {
  jwt: JoseTokenServiceConfig;
}

export interface IdentityModuleDeps {
  postgres: PostgresDatabase;
  idGenerator: IdGenerator;
  clock: Clock;
  config: IdentityModuleConfig;
}

export function identityModuleBuilder({
  postgres,
  idGenerator,
  clock,
  config,
}: IdentityModuleDeps): IdentityModule {
  const professionalRepository = pgProfessionalRepositoryBuilder({ postgres });
  const passwordHasher = argon2PasswordHasherBuilder();
  const tokenService = joseTokenServiceBuilder({ config: config.jwt, clock });

  return {
    registerProfessional: registerProfessionalBuilder({
      professionalRepository,
      passwordHasher,
      idGenerator,
    }),
    authenticateProfessional: authenticateProfessionalBuilder({
      professionalRepository,
      passwordHasher,
      tokenService,
    }),
  };
}
