import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import { createProfessionalId } from '../../../../shared/domain/professional-id.js';
import { createEmail, type Email } from '../../domain/email.js';
import { assertPasswordPolicy } from '../../domain/password-policy.js';
import { changePassword, createProfessional } from '../../domain/professional.js';
import type { ProfessionalRepository } from '../../domain/professional-repository.js';
import type { PasswordHasher } from '../ports/password-hasher.js';
import { isNil } from '../../../../shared/utils/type-checkers.js';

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

/**
 * Creates a professional, or resets its password when the email already exists. Each path performs
 * a single write, so no transaction is needed; a concurrent run with the same new email fails on
 * the unique email constraint.
 */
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
      const id = createProfessionalId(idGenerator.generate());
      await professionals.save(createProfessional({ id, email, passwordHash }));
      return { outcome: 'created', email };
    }

    await professionals.save(changePassword(existing, passwordHash));
    return { outcome: 'passwordUpdated', email };
  };
}
