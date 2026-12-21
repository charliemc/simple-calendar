import type { Pool } from 'pg';

import { professionalRepositoryContract } from '#modules/identity/domain/professional/ports/professional-repository.contract.js';
import type { ProfessionalRepository } from '#modules/identity/domain/professional/ports/professional-repository.js';
import { aProfessional } from '#modules/identity/domain/professional/professional.mother.js';
import { pgDatabaseBuilder } from '#shared/database/pg-database.js';
import { createPool } from '#shared/database/pool.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

import { pgProfessionalRepositoryBuilder } from './pg-professional-repository.js';

let pool: Pool;

beforeAll(() => {
  pool = createPool(testDatabaseUrl());
});

afterAll(async () => {
  await pool.end();
});

/** Empties the table and builds a repository over the test database. */
async function makeRepository(): Promise<ProfessionalRepository> {
  await pool.query('TRUNCATE professionals');
  return pgProfessionalRepositoryBuilder({ database: pgDatabaseBuilder({ pool }) });
}

describe('PgProfessionalRepository', () => {
  professionalRepositoryContract(makeRepository);

  describe('PostgreSQL only', () => {
    let repository: ProfessionalRepository;

    beforeEach(async () => {
      repository = await makeRepository();
    });

    it('updates an existing professional by id', async () => {
      const professional = aProfessional({ passwordHash: 'hash-1' });
      await repository.save(professional);

      const updated = { ...professional, passwordHash: 'hash-2' };

      await repository.save(updated);

      expect(await repository.findByEmail(professional.email)).toEqual(updated);
    });

    it('surfaces the unique violation when another id uses the same email', async () => {
      const professional = aProfessional({ id: '0f8fad5b-d9cb-469f-a165-70867728950e' });
      await repository.save(professional);

      await expect(
        repository.save(
          aProfessional({ id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', email: professional.email }),
        ),
      ).rejects.toThrow(expect.objectContaining({ constraint: 'professionals_email_unique' }));
    });
  });
});
