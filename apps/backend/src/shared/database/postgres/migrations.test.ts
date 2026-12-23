import { testDatabaseUrl } from '#test-support/test-database.js';

import { type PostgresClient, postgresClientBuilder } from './postgres-client.js';

let postgres: PostgresClient;

beforeAll(() => {
  postgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });
});

afterAll(async () => {
  await postgres.close();
});

describe('migrations', () => {
  it('enables the btree_gist extension', async () => {
    const rows = await postgres.query("SELECT 1 FROM pg_extension WHERE extname = 'btree_gist'");

    expect(rows).toHaveLength(1);
  });
});
