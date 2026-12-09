import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import { isNil } from '../../../../shared/utils/type-checkers.js';
import { createEmail, type Email } from '../../domain/email.js';
import { assertPasswordPolicy } from '../../domain/password-policy.js';
import { changePassword, createProfessional } from '../../domain/professional.js';
import type { ProfessionalRepository } from '../../domain/professional-repository.js';
import type { PasswordHasher } from '../ports/password-hasher.js';

export interface ProvisionProfessionalDeps {
  professionals: ProfessionalRepository;
  passwordHasher: PasswordHasher;
  idGenerator: IdGenerator;
}

export interface ProvisionProfessionalInput {
  email: string;
  password: string;
}

export interface ProvisionProfessionalResult {
  outcome: 'created' | 'passwordUpdated';
  email: Email;
}

export interface ProvisionProfessional {
  (input: ProvisionProfessionalInput): Promise<ProvisionProfessionalResult>;
}

export function createProvisionProfessional({
  professionals,
  passwordHasher,
  idGenerator,
}: ProvisionProfessionalDeps): ProvisionProfessional {
  return async ({ email: rawEmail, password }) => {
    const email = createEmail(rawEmail);
    assertPasswordPolicy(password);
    const passwordHash = await passwordHasher.hash(password);

    const existing = await professionals.findByEmail(email);

    if (isNil(existing)) {
      await professionals.save(
        createProfessional({ id: idGenerator.generate(), email, passwordHash }),
      );
      return { outcome: 'created', email };
    }

    await professionals.save(changePassword(existing, passwordHash));
    return { outcome: 'passwordUpdated', email };
  };
}
