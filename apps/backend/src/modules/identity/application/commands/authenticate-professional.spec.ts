import { InvalidCredentialsError } from '#modules/identity/domain/professional/errors/invalid-credentials-error.js';
import { createPassword } from '#modules/identity/domain/professional/password.js';
import { aProfessional } from '#modules/identity/domain/professional/professional.mother.js';
import { inMemoryPasswordHasherBuilder } from '#modules/identity/infrastructure/crypto/password-hasher/in-memory-password-hasher/in-memory-password-hasher.fake.js';
import { fixedTokenService } from '#modules/identity/infrastructure/crypto/token-service/fixed-token-service/fixed-token-service.fake.js';
import { inMemoryProfessionalRepositoryBuilder } from '#modules/identity/infrastructure/persistence/professional-repository/in-memory-professional-repository/in-memory-professional-repository.fake.js';
import { ValidationError } from '#modules/shared/domain/errors/validation-error.js';

import {
  authenticateProfessionalBuilder,
  type AuthenticateProfessionalDeps,
} from './authenticate-professional.js';

const PASSWORD = 'correct horse battery staple';
const ISSUED_TOKEN = {
  token: 'issued-token',
  expiresAt: new Date('2026-01-15T18:00:00.000Z'),
};

function setUp(overrides: Partial<AuthenticateProfessionalDeps> = {}) {
  const deps = {
    professionalRepository: inMemoryProfessionalRepositoryBuilder(),
    passwordHasher: inMemoryPasswordHasherBuilder(),
    tokenService: fixedTokenService(ISSUED_TOKEN),
    ...overrides,
  };

  return { ...deps, authenticateProfessional: authenticateProfessionalBuilder(deps) };
}

describe('AuthenticateProfessional', () => {
  it('returns the issued token for valid credentials, whatever the casing of the email', async () => {
    const { authenticateProfessional, professionalRepository, passwordHasher } = setUp({
      tokenService: fixedTokenService(ISSUED_TOKEN),
    });
    const passwordHash = await passwordHasher.hash(createPassword(PASSWORD));
    await professionalRepository.save(aProfessional({ email: 'owner@example.com', passwordHash }));

    const result = await authenticateProfessional({
      email: 'Owner@Example.com',
      password: PASSWORD,
    });

    expect(result).toEqual(ISSUED_TOKEN);
  });

  it('rejects an unknown email', async () => {
    const { authenticateProfessional } = setUp();

    await expect(
      authenticateProfessional({ email: 'nobody@example.com', password: PASSWORD }),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it.each([
    ['valid for signup, but not matching', 'another valid password'],
    ['too short for signup', 'a'.repeat(14)],
    ['too long for signup', 'a'.repeat(129)],
  ])('rejects a wrong password: %s', async (_case, password) => {
    const { authenticateProfessional, professionalRepository, passwordHasher } = setUp();
    const passwordHash = await passwordHasher.hash(createPassword(PASSWORD));
    await professionalRepository.save(aProfessional({ email: 'owner@example.com', passwordHash }));

    await expect(
      authenticateProfessional({ email: 'owner@example.com', password }),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('rejects a malformed email with a ValidationError', async () => {
    const { authenticateProfessional } = setUp();

    await expect(
      authenticateProfessional({ email: 'not-an-email', password: PASSWORD }),
    ).rejects.toThrow(ValidationError);
  });
});
