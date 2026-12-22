import { createEmail } from '#modules/identity/domain/professional/email.js';
import { EmailAlreadyRegisteredError } from '#modules/identity/domain/professional/errors/email-already-registered-error.js';
import { aProfessional } from '#modules/identity/domain/professional/professional.mother.js';
import { IdAlreadyInUseError } from '#modules/shared/domain/errors/id-already-in-use-error.js';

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

  it('rejects a second professional with the same email', async () => {
    const email = 'owner@example.com';
    await repository.save(aProfessional({ id: '0f8fad5b-d9cb-469f-a165-70867728950e', email }));

    await expect(
      repository.save(aProfessional({ id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', email })),
    ).rejects.toThrow(EmailAlreadyRegisteredError);
  });

  it('rejects a second professional with the same id', async () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    await repository.save(aProfessional({ id, email: 'owner@example.com' }));

    await expect(
      repository.save(aProfessional({ id, email: 'other@example.com' })),
    ).rejects.toThrow(IdAlreadyInUseError);
  });
}
