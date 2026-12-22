import { EmailAlreadyRegisteredError } from '#modules/identity/domain/professional/errors/email-already-registered-error.js';
import type { PasswordHasher } from '#modules/identity/domain/professional/ports/password-hasher.js';
import type { ProfessionalRepository } from '#modules/identity/domain/professional/ports/professional-repository.js';
import { createProfessionalWithPassword } from '#modules/identity/domain/professional/professional.js';
import type { IdGenerator } from '#modules/shared/domain/ports/id-generator.js';
import type { ProfessionalId } from '#modules/shared/domain/professional-id.js';
import { isNil } from '#shared/utils/type-checkers.js';

export interface RegisterProfessionalInput {
  name: string;
  email: string;
  password: string;
}

export interface RegisterProfessionalResult {
  id: ProfessionalId;
}

export type RegisterProfessional = (
  input: RegisterProfessionalInput,
) => Promise<RegisterProfessionalResult>;

export interface RegisterProfessionalDeps {
  professionalRepository: ProfessionalRepository;
  passwordHasher: PasswordHasher;
  idGenerator: IdGenerator;
}

export function registerProfessionalBuilder({
  professionalRepository,
  passwordHasher,
  idGenerator,
}: RegisterProfessionalDeps): RegisterProfessional {
  return async function registerProfessional(input) {
    const professional = await createProfessionalWithPassword(
      { ...input, id: idGenerator.generate() },
      passwordHasher,
    );

    const registered = await professionalRepository.findByEmail(professional.email);
    if (!isNil(registered)) {
      throw new EmailAlreadyRegisteredError();
    }

    await professionalRepository.save(professional);
    return { id: professional.id };
  };
}
