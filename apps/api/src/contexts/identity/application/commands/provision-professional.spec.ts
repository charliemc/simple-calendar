import { beforeEach, describe, expect, it } from 'vitest';

import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import { createProfessionalId } from '../../../../shared/domain/professional-id.js';
import { createEmail, type Email } from '../../domain/email.js';
import { InvalidEmailError } from '../../domain/errors/invalid-email-error.js';
import { PasswordPolicyViolationError } from '../../domain/errors/password-policy-violation-error.js';
import { createProfessional, type Professional } from '../../domain/professional.js';
import type { ProfessionalRepository } from '../../domain/professional-repository.js';
import type { PasswordHasher } from '../ports/password-hasher.js';
import { createProvisionProfessional } from './provision-professional.js';

const GENERATED_ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const EXISTING_ID = createProfessionalId('7c9e6679-7425-40de-944b-e07fc1f90ae7');
const PASSWORD = 'a-long-enough-password';

let stored: Map<Email, Professional>;
let saved: Professional[];

const professionals: ProfessionalRepository = {
  findByEmail: async (email) => stored.get(email) ?? null,
  save: async (professional) => {
    saved.push(professional);
    stored.set(professional.email, professional);
  },
};
const passwordHasher: PasswordHasher = {
  hash: async (plain) => `hashed:${plain}`,
  verify: async (plain, storedHash) => storedHash === `hashed:${plain}`,
};
const idGenerator: IdGenerator = { generate: () => GENERATED_ID };

const provisionProfessional = createProvisionProfessional({
  professionals,
  passwordHasher,
  idGenerator,
});

beforeEach(() => {
  stored = new Map();
  saved = [];
});

describe('ProvisionProfessional', () => {
  it('creates a professional with the generated id and the hashed password', async () => {
    const result = await provisionProfessional({
      email: ' Owner@Example.com ',
      password: PASSWORD,
    });

    expect(result).toEqual({ outcome: 'created', email: 'owner@example.com' });
    expect(saved).toEqual([
      { id: GENERATED_ID, email: 'owner@example.com', passwordHash: `hashed:${PASSWORD}` },
    ]);
  });

  it('updates the password of an existing professional with the same email', async () => {
    const email = createEmail('owner@example.com');
    stored.set(email, createProfessional({ id: EXISTING_ID, email, passwordHash: 'old-hash' }));

    const result = await provisionProfessional({ email: 'OWNER@example.com', password: PASSWORD });

    expect(result).toEqual({ outcome: 'passwordUpdated', email: 'owner@example.com' });
    expect(saved).toEqual([{ id: EXISTING_ID, email, passwordHash: `hashed:${PASSWORD}` }]);
  });

  it('rejects an invalid email without saving', async () => {
    await expect(
      provisionProfessional({ email: 'not-an-email', password: PASSWORD }),
    ).rejects.toThrow(InvalidEmailError);
    expect(saved).toEqual([]);
  });

  it('rejects a password that violates the policy without saving', async () => {
    await expect(
      provisionProfessional({ email: 'owner@example.com', password: 'too-short' }),
    ).rejects.toThrow(PasswordPolicyViolationError);
    expect(saved).toEqual([]);
  });
});
