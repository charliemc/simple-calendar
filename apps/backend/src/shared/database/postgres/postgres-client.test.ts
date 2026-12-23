import { silenceConsoleError } from '#test-support/console.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

import { type PostgresClient, postgresClientBuilder } from './postgres-client.js';

interface ProbeRow {
  value: string;
}

let postgres: PostgresClient;

beforeAll(async () => {
  postgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });
  await postgres.query('CREATE TABLE IF NOT EXISTS client_probe (value text NOT NULL)');
});

beforeEach(async () => {
  await postgres.query('TRUNCATE client_probe');
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await postgres.query('DROP TABLE IF EXISTS client_probe');
  await postgres.close();
});

async function storedValues(): Promise<string[]> {
  const rows = await postgres.query<ProbeRow>('SELECT value FROM client_probe ORDER BY value');
  return rows.map((row) => row.value);
}

describe('PostgresClient', () => {
  it('returns every matching row', async () => {
    await postgres.query("INSERT INTO client_probe VALUES ('a'), ('b')");

    const rows = await postgres.query<ProbeRow>(
      'SELECT value FROM client_probe WHERE value <> $1 ORDER BY value',
      ['c'],
    );

    expect(rows).toEqual([{ value: 'a' }, { value: 'b' }]);
  });

  it('returns an empty list when nothing matches', async () => {
    expect(await postgres.query<ProbeRow>('SELECT value FROM client_probe')).toEqual([]);
  });

  it('persists writes', async () => {
    await postgres.query('INSERT INTO client_probe VALUES ($1)', ['written']);

    expect(await storedValues()).toEqual(['written']);
  });

  it('keeps answering after PostgreSQL closes an idle connection', async () => {
    const log = silenceConsoleError();
    const [connection] = await postgres.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    const otherPostgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });

    await otherPostgres.query('SELECT pg_terminate_backend($1)', [connection?.pid]);
    await otherPostgres.close();
    await vi.waitFor(() => expect(log).toHaveBeenCalled());

    expect(await postgres.query('SELECT 1 AS value')).toEqual([{ value: 1 }]);
  });
});
