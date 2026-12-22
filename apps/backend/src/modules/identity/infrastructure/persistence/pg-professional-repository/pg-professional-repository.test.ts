import type { Pool } from 'pg';

import { professionalRepositoryContract } from '#modules/identity/domain/professional/ports/professional-repository.contract.js';
import type { ProfessionalRepository } from '#modules/identity/domain/professional/ports/professional-repository.js';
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
});
