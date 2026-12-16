import { createEmail } from '#identity/domain/email.js';
import { inMemoryPasswordHasherBuilder } from '#identity/domain/in-memory-password-hasher.fake.js';
import { inMemoryProfessionalRepositoryBuilder } from '#identity/domain/in-memory-professional-repository.fake.js';
import { ValidationError } from '#shared/domain/errors/validation-error.js';
import { fixedIdGenerator } from '#shared/domain/fixed-id-generator.fake.js';

import { registerProfessionalBuilder } from './register-professional.js';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const PASSWORD = 'correct horse battery staple';

/** Builds the command over fresh fakes and returns them for inspection. */
function setUp() {
  const professionalRepository = inMemoryProfessionalRepositoryBuilder();
  const passwordHasher = inMemoryPasswordHasherBuilder();
  const registerProfessional = registerProfessionalBuilder({
    professionalRepository,
    passwordHasher,
    idGenerator: fixedIdGenerator(ID),
  });
  return { registerProfessional, professionalRepository, passwordHasher };
}

describe('RegisterProfessional', () => {
  it('rejects invalid input with a ValidationError and saves nothing', async () => {
    const { registerProfessional, professionalRepository } = setUp();

    await expect(
      registerProfessional({ name: ' ', email: 'owner@example.com', password: PASSWORD }),
    ).rejects.toThrow(ValidationError);
    expect(await professionalRepository.findByEmail(createEmail('owner@example.com'))).toBeNull();
  });
});
