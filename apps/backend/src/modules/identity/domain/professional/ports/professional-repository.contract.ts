import { createEmail } from '#modules/identity/domain/professional/email.js';
import { aProfessional } from '#modules/identity/domain/professional/professional.mother.js';

import type { ProfessionalRepository } from './professional-repository.js';

export function professionalRepositoryContract(
  makeRepository: () => Promise<ProfessionalRepository>,
): void {
  let repository: ProfessionalRepository;

  beforeEach(async () => {
    repository = await makeRepository();
  });

  it('returns null when no professional has the email', async () => {
    expect(await repository.findByEmail(createEmail('nobody@example.com'))).toBeNull();
  });

  it('finds a saved professional by email', async () => {
    const professional = aProfessional();

    await repository.save(professional);

    expect(await repository.findByEmail(professional.email)).toEqual(professional);
  });
}
