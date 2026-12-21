import { inMemoryPasswordHasherBuilder } from '#modules/identity/domain/in-memory-password-hasher.fake.js';
import { inMemoryProfessionalRepositoryBuilder } from '#modules/identity/domain/in-memory-professional-repository.fake.js';
import { ValidationError } from '#modules/shared/domain/errors/validation-error.js';
import { fixedIdGenerator } from '#modules/shared/domain/fixed-id-generator.fake.js';

import { registerProfessionalBuilder } from './register-professional.js';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const PASSWORD = 'correct horse battery staple';

/** Builds the command over fresh fakes and the fixed `IdGenerator`. */
function setUp() {
  return registerProfessionalBuilder({
    professionalRepository: inMemoryProfessionalRepositoryBuilder(),
    passwordHasher: inMemoryPasswordHasherBuilder(),
    idGenerator: fixedIdGenerator(ID),
  });
}

describe('RegisterProfessional', () => {
  it('returns the generated id for valid input', async () => {
    const registerProfessional = setUp();

    const result = await registerProfessional({
      name: 'Ada Lovelace',
      email: 'owner@example.com',
      password: PASSWORD,
    });

    expect(result).toEqual({ id: ID });
  });

  it('rejects invalid input with a ValidationError', async () => {
    const registerProfessional = setUp();

    await expect(
      registerProfessional({ name: ' ', email: 'owner@example.com', password: PASSWORD }),
    ).rejects.toThrow(ValidationError);
  });
});
