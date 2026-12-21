import {
  type RegisterProfessional,
  registerProfessionalBuilder,
} from '#modules/identity/application/commands/register-professional.js';
import type { IdGenerator } from '#modules/shared/domain/ports/id-generator.js';
import type { Database } from '#shared/database/database.js';

import { argon2PasswordHasherBuilder } from './crypto/argon2-password-hasher/argon2-password-hasher.js';
import { pgProfessionalRepositoryBuilder } from './persistence/pg-professional-repository/pg-professional-repository.js';

export interface IdentityModule {
  registerProfessional: RegisterProfessional;
}

export interface IdentityModuleDeps {
  database: Database;
  idGenerator: IdGenerator;
}

export function identityModuleBuilder({
  database,
  idGenerator,
}: IdentityModuleDeps): IdentityModule {
  const professionalRepository = pgProfessionalRepositoryBuilder({ database });
  const passwordHasher = argon2PasswordHasherBuilder();

  return {
    registerProfessional: registerProfessionalBuilder({
      professionalRepository,
      passwordHasher,
      idGenerator,
    }),
  };
}
