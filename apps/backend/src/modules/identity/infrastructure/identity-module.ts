import {
  type RegisterProfessional,
  registerProfessionalBuilder,
} from '#modules/identity/application/commands/register-professional.js';
import type { IdGenerator } from '#modules/shared/domain/ports/id-generator.js';
import type { PostgresDatabase } from '#shared/database/postgres/postgres-database.js';

import { argon2PasswordHasherBuilder } from './crypto/argon2-password-hasher/argon2-password-hasher.js';
import { pgProfessionalRepositoryBuilder } from './persistence/pg-professional-repository/pg-professional-repository.js';

export interface IdentityModule {
  registerProfessional: RegisterProfessional;
}

export interface IdentityModuleDeps {
  postgres: PostgresDatabase;
  idGenerator: IdGenerator;
}

export function identityModuleBuilder({
  postgres,
  idGenerator,
}: IdentityModuleDeps): IdentityModule {
  const professionalRepository = pgProfessionalRepositoryBuilder({ postgres });
  const passwordHasher = argon2PasswordHasherBuilder();

  return {
    registerProfessional: registerProfessionalBuilder({
      professionalRepository,
      passwordHasher,
      idGenerator,
    }),
  };
}
