import { createEmail } from '#modules/identity/domain/professional/email.js';
import { EmailAlreadyRegisteredError } from '#modules/identity/domain/professional/errors/email-already-registered-error.js';
import { aProfessional } from '#modules/identity/domain/professional/professional.mother.js';
import { inMemoryPasswordHasherBuilder } from '#modules/identity/infrastructure/crypto/password-hasher/in-memory-password-hasher/in-memory-password-hasher.fake.js';
import { inMemoryProfessionalRepositoryBuilder } from '#modules/identity/infrastructure/persistence/professional-repository/in-memory-professional-repository/in-memory-professional-repository.fake.js';
import { ValidationError } from '#modules/shared/domain/errors/validation-error.js';
import { fixedIdGenerator } from '#modules/shared/infrastructure/runtime/id-generator/fixed-id-generator/fixed-id-generator.fake.js';

import {
  registerProfessionalBuilder,
  type RegisterProfessionalDeps,
} from './register-professional.js';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const PASSWORD = 'correct horse battery staple';

function setUp(overrides: Partial<RegisterProfessionalDeps> = {}) {
  const deps = {
    professionalRepository: inMemoryProfessionalRepositoryBuilder(),
    passwordHasher: inMemoryPasswordHasherBuilder(),
    idGenerator: fixedIdGenerator(ID),
    ...overrides,
  };

  return { ...deps, registerProfessional: registerProfessionalBuilder(deps) };
}

describe('RegisterProfessional', () => {
  it('returns the generated id for valid input', async () => {
    const { registerProfessional } = setUp({ idGenerator: fixedIdGenerator(ID) });

    const result = await registerProfessional({
      name: 'Ada Lovelace',
      email: 'owner@example.com',
      password: PASSWORD,
    });

    expect(result).toEqual({ id: ID });
  });

  it('saves the professional', async () => {
    const { registerProfessional, professionalRepository } = setUp({
      idGenerator: fixedIdGenerator(ID),
    });

    await registerProfessional({
      name: 'Ada Lovelace',
      email: 'owner@example.com',
      password: PASSWORD,
    });

    const saved = await professionalRepository.findByEmail(createEmail('owner@example.com'));
    expect(saved).toMatchObject({ id: ID, email: 'owner@example.com', name: 'Ada Lovelace' });
  });

  it('rejects invalid input with a ValidationError', async () => {
    const { registerProfessional } = setUp();

    await expect(
      registerProfessional({ name: ' ', email: 'owner@example.com', password: PASSWORD }),
    ).rejects.toThrow(ValidationError);
  });

  it('rejects an email that is already registered, whatever its casing', async () => {
    const otherId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    const { registerProfessional, professionalRepository } = setUp();
    await professionalRepository.save(aProfessional({ id: otherId, email: 'owner@example.com' }));

    await expect(
      registerProfessional({
        name: 'Ada Lovelace',
        email: 'Owner@Example.com',
        password: PASSWORD,
      }),
    ).rejects.toThrow(EmailAlreadyRegisteredError);
  });
});
