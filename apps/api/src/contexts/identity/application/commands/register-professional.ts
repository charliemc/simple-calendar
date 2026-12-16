import type { PasswordHasher } from '#identity/domain/password-hasher.js';
import { createProfessionalWithPassword } from '#identity/domain/professional.js';
import type { ProfessionalRepository } from '#identity/domain/professional-repository.js';
import type { IdGenerator } from '#shared/domain/id-generator.js';
import type { ProfessionalId } from '#shared/domain/professional-id.js';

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
    await professionalRepository.save(professional);
    return { id: professional.id };
  };
}
