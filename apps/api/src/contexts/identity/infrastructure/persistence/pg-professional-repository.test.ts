import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createEmail } from '#identity/domain/email.js';
import { createProfessional } from '#identity/domain/professional.js';
import type { ProfessionalRepository } from '#identity/domain/professional-repository.js';
import { pgDatabaseBuilder } from '#shared/infrastructure/database/pg-database.js';
import { createPool } from '#shared/infrastructure/database/pool.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

import { pgProfessionalRepositoryBuilder } from './pg-professional-repository.js';

let pool: Pool;
let repository: ProfessionalRepository;

const professional = createProfessional({
  id: '0f8fad5b-d9cb-469f-a165-70867728950e',
  email: 'owner@example.com',
  name: 'Ada Lovelace',
  passwordHash: 'hash-1',
});

beforeAll(() => {
  pool = createPool(testDatabaseUrl());
  repository = pgProfessionalRepositoryBuilder({ database: pgDatabaseBuilder({ pool }) });
});

beforeEach(async () => {
  await pool.query('TRUNCATE professionals');
});

afterAll(async () => {
  await pool.end();
});

describe('PgProfessionalRepository', () => {
  it('returns null when no professional has the email', async () => {
    expect(await repository.findByEmail(createEmail('nobody@example.com'))).toBeNull();
  });

  it('inserts a professional and finds it by email', async () => {
    await repository.save(professional);

    expect(await repository.findByEmail(createEmail('owner@example.com'))).toEqual(professional);
  });

  it('updates an existing professional by id', async () => {
    await repository.save(professional);

    const updated = { ...professional, passwordHash: 'hash-2' };

    await repository.save(updated);

    expect(await repository.findByEmail(professional.email)).toEqual(updated);
  });

  it('surfaces the unique violation when another id uses the same email', async () => {
    await repository.save(professional);

    await expect(
      repository.save(
        createProfessional({
          id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
          email: professional.email,
          name: professional.name,
          passwordHash: professional.passwordHash,
        }),
      ),
    ).rejects.toThrow(expect.objectContaining({ constraint: 'professionals_email_unique' }));
  });
});
