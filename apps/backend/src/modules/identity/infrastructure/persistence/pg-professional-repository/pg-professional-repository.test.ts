import { professionalRepositoryContract } from '#modules/identity/domain/professional/ports/professional-repository.contract.js';
import type { ProfessionalRepository } from '#modules/identity/domain/professional/ports/professional-repository.js';
import {
  type PostgresClient,
  postgresClientBuilder,
} from '#shared/database/postgres/postgres-client.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

import { pgProfessionalRepositoryBuilder } from './pg-professional-repository.js';

let postgres: PostgresClient;

beforeAll(() => {
  postgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });
});

afterAll(async () => {
  await postgres.close();
});

/** Empties the table and builds a repository over the test database. */
async function makeRepository(): Promise<ProfessionalRepository> {
  await postgres.query('TRUNCATE professionals');
  return pgProfessionalRepositoryBuilder({ postgres });
}

describe('PgProfessionalRepository', () => {
  professionalRepositoryContract(makeRepository);
});
