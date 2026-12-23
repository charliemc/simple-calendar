import { silenceConsoleError } from '#test-support/console.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

import { type PostgresClient, postgresClientBuilder } from './postgres-client.js';
import type { PostgresDatabase } from './postgres-database.js';
import { TransactionFailedError } from './transaction-failed-error.js';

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

/** Identifies the connection that runs the query, so a test can tell whether the pool reuses it. */
async function connectionId(database: PostgresDatabase): Promise<number | undefined> {
  const [row] = await database.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
  return row?.pid;
}

describe('PostgresClient query', () => {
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
    const closedConnection = await connectionId(postgres);
    const otherPostgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });

    await otherPostgres.query('SELECT pg_terminate_backend($1)', [closedConnection]);
    await otherPostgres.close();
    await vi.waitFor(() => expect(log).toHaveBeenCalled());

    expect(await postgres.query('SELECT 1 AS value')).toEqual([{ value: 1 }]);
  });
});

describe('PostgresClient transaction', () => {
  it('persists the writes and returns the result on success', async () => {
    const result = await postgres.transaction(async (transaction) => {
      await transaction.query("INSERT INTO client_probe VALUES ('committed')");
      return 'done';
    });

    expect(result).toBe('done');
    expect(await storedValues()).toEqual(['committed']);
  });

  it('discards the writes and rethrows the original error on failure', async () => {
    const failure = new Error('abort');

    await expect(
      postgres.transaction(async (transaction) => {
        await transaction.query("INSERT INTO client_probe VALUES ('rolled back')");
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(await storedValues()).toEqual([]);
  });

  it('returns its connection to the pool on success', async () => {
    const usedConnection = await postgres.transaction(connectionId);

    expect(await connectionId(postgres)).toBe(usedConnection);
  });

  it('returns its connection to the pool on failure', async () => {
    let usedConnection: number | undefined;

    await expect(
      postgres.transaction(async (transaction) => {
        usedConnection = await connectionId(transaction);
        throw new Error('abort');
      }),
    ).rejects.toThrow('abort');

    expect(await connectionId(postgres)).toBe(usedConnection);
  });

  it('joins the open transaction when it is opened inside another', async () => {
    const failure = new Error('abort');

    await expect(
      postgres.transaction(async (transaction) => {
        await transaction.transaction((nested) =>
          nested.query("INSERT INTO client_probe VALUES ('nested')"),
        );
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(await storedValues()).toEqual([]);
  });

  it('rejects and saves nothing when a failed query is caught inside', async () => {
    await expect(
      postgres.transaction(async (transaction) => {
        await transaction.query("INSERT INTO client_probe VALUES ('before the failure')");
        await transaction.query('INSERT INTO client_probe VALUES (NULL)').catch(() => {});
      }),
    ).rejects.toThrow(TransactionFailedError);

    expect(await storedValues()).toEqual([]);
  });

  it('rejects and saves nothing when a failed nested transaction is caught inside', async () => {
    const failure = new Error('abort');

    await expect(
      postgres.transaction(async (transaction) => {
        await transaction
          .transaction(async (nested) => {
            await nested.query("INSERT INTO client_probe VALUES ('nested')");
            throw failure;
          })
          .catch(() => {});
      }),
    ).rejects.toThrow(new TransactionFailedError({ cause: failure }));

    expect(await storedValues()).toEqual([]);
  });
});
