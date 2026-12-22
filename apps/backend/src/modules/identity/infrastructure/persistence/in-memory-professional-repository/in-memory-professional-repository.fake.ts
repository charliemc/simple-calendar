import { EmailAlreadyRegisteredError } from '#modules/identity/domain/professional/errors/email-already-registered-error.js';
import type { ProfessionalRepository } from '#modules/identity/domain/professional/ports/professional-repository.js';
import type { Professional } from '#modules/identity/domain/professional/professional.js';
import { IdAlreadyInUseError } from '#modules/shared/domain/errors/id-already-in-use-error.js';

export function inMemoryProfessionalRepositoryBuilder(): ProfessionalRepository {
  const professionals: Professional[] = [];

  return {
    async findByEmail(email) {
      return professionals.find((professional) => professional.email === email) ?? null;
    },

    async save(professional) {
      if (professionals.some(({ id }) => id === professional.id)) {
        throw new IdAlreadyInUseError();
      }
      if (professionals.some(({ email }) => email === professional.email)) {
        throw new EmailAlreadyRegisteredError();
      }
      professionals.push(professional);
    },
  };
}
