import type { ProfessionalRepository } from '#modules/identity/domain/professional/ports/professional-repository.js';
import type { Professional } from '#modules/identity/domain/professional/professional.js';

export function inMemoryProfessionalRepositoryBuilder(): ProfessionalRepository {
  const professionals = new Map<string, Professional>();

  return {
    async findByEmail(email) {
      return (
        [...professionals.values()].find((professional) => professional.email === email) ?? null
      );
    },

    async save(professional) {
      professionals.set(professional.id, professional);
    },
  };
}
