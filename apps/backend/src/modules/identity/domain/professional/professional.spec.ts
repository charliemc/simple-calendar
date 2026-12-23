import { inMemoryPasswordHasherBuilder } from '#modules/identity/infrastructure/crypto/password-hasher/in-memory-password-hasher/in-memory-password-hasher.fake.js';
import { InvalidIdError } from '#modules/shared/domain/errors/invalid-id-error.js';
import { ValidationError } from '#modules/shared/domain/errors/validation-error.js';

import {
  createProfessional,
  type CreateProfessionalProps,
  createProfessionalWithPassword,
  type CreateProfessionalWithPasswordProps,
} from './professional.js';

const PROPS: CreateProfessionalProps = {
  id: '0F8FAD5B-D9CB-469F-A165-70867728950E',
  email: ' Owner@Example.com ',
  name: ' Ada Lovelace ',
  passwordHash: 'hash-1',
};

const PROPS_WITH_PASSWORD: CreateProfessionalWithPasswordProps = {
  id: '0f8fad5b-d9cb-469f-a165-70867728950e',
  email: ' Owner@Example.com ',
  name: ' Ada Lovelace ',
  password: 'correct horse battery staple',
};

describe('createProfessional', () => {
  it('builds a professional from raw values, normalizing its value objects', () => {
    expect(createProfessional(PROPS)).toEqual({
      id: '0f8fad5b-d9cb-469f-a165-70867728950e',
      email: 'owner@example.com',
      name: 'Ada Lovelace',
      passwordHash: 'hash-1',
    });
  });

  it('rejects an invalid id', () => {
    expect(() => createProfessional({ ...PROPS, id: 'not-a-uuid' })).toThrow(InvalidIdError);
  });

  it('reports an invalid email and name together in one ValidationError', () => {
    const invalidProps = { ...PROPS, email: 'not-an-email', name: ' ' };

    expect(() => createProfessional(invalidProps)).toThrow(ValidationError);
    expect(() => createProfessional(invalidProps)).toThrow(
      expect.objectContaining({
        issues: [
          expect.objectContaining({ field: 'email' }),
          expect.objectContaining({ field: 'name' }),
        ],
      }),
    );
  });
});

describe('createProfessionalWithPassword', () => {
  it('reports an invalid email, name and password together in one ValidationError', async () => {
    const creation = createProfessionalWithPassword(
      { ...PROPS_WITH_PASSWORD, email: 'not-an-email', name: ' ', password: 'short' },
      inMemoryPasswordHasherBuilder(),
    );

    await expect(creation).rejects.toThrow(ValidationError);
    await expect(creation).rejects.toThrow(
      expect.objectContaining({
        issues: [
          expect.objectContaining({ field: 'email' }),
          expect.objectContaining({ field: 'name' }),
          expect.objectContaining({ field: 'password' }),
        ],
      }),
    );
  });

  it('builds the professional with a hash that verifies the password', async () => {
    const passwordHasher = inMemoryPasswordHasherBuilder();

    const professional = await createProfessionalWithPassword(PROPS_WITH_PASSWORD, passwordHasher);

    expect(professional).toEqual({
      id: '0f8fad5b-d9cb-469f-a165-70867728950e',
      email: 'owner@example.com',
      name: 'Ada Lovelace',
      passwordHash: expect.any(String),
    });
    expect(
      await passwordHasher.verify('correct horse battery staple', professional.passwordHash),
    ).toBe(true);
  });
});
