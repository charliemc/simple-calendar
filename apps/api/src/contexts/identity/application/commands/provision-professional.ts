import type { PasswordHasher } from '#identity/application/ports/password-hasher.js';
import { createEmail, type Email } from '#identity/domain/email.js';
import { assertPasswordPolicy } from '#identity/domain/password-policy.js';
import { changePassword, createProfessional } from '#identity/domain/professional.js';
import type { ProfessionalRepository } from '#identity/domain/professional-repository.js';
import type { IdGenerator } from '#shared/domain/id-generator.js';
import { isNil } from '#shared/utils/type-checkers.js';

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

export interface ProvisionProfessionalDeps {
  professionalRepository: ProfessionalRepository;
  passwordHasher: PasswordHasher;
  idGenerator: IdGenerator;
}

export function createProvisionProfessional({
  professionalRepository,
  passwordHasher,
  idGenerator,
}: ProvisionProfessionalDeps): ProvisionProfessional {
  return async function provisionProfessional({ email: rawEmail, password }) {
    const email = createEmail(rawEmail);
    assertPasswordPolicy(password);
    const passwordHash = await passwordHasher.hash(password);

    const existing = await professionalRepository.findByEmail(email);

    if (isNil(existing)) {
      await professionalRepository.save(
        createProfessional({ id: idGenerator.generate(), email, passwordHash }),
      );
      return { outcome: 'created', email };
    }

    await professionalRepository.save(changePassword(existing, passwordHash));
    return { outcome: 'passwordUpdated', email };
  };
}
