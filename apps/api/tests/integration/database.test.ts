import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createPool, withTransaction } from '../../src/shared/infrastructure/database/pool.js';
import { testDatabaseUrl } from './test-database.js';

let pool: Pool;

beforeAll(async () => {
  pool = createPool(testDatabaseUrl());
  await pool.query('CREATE TABLE IF NOT EXISTS transaction_probe (value text NOT NULL)');
});

beforeEach(async () => {
  await pool.query('TRUNCATE transaction_probe');
});

afterAll(async () => {
  await pool.query('DROP TABLE IF EXISTS transaction_probe');
  await pool.end();
});

async function storedValues(): Promise<string[]> {
  const { rows } = await pool.query<{ value: string }>('SELECT value FROM transaction_probe');
  return rows.map((row) => row.value);
}

describe('migrations', () => {
  it('enables the btree_gist extension', async () => {
    const { rowCount } = await pool.query(
      "SELECT 1 FROM pg_extension WHERE extname = 'btree_gist'",
    );

    expect(rowCount).toBe(1);
  });
});

describe('withTransaction against PostgreSQL', () => {
  it('persists the writes on success', async () => {
    await withTransaction(pool, async (client) => {
      await client.query("INSERT INTO transaction_probe VALUES ('committed')");
    });

    expect(await storedValues()).toEqual(['committed']);
  });

  it('discards the writes and releases the client on failure', async () => {
    await expect(
      withTransaction(pool, async (client) => {
        await client.query("INSERT INTO transaction_probe VALUES ('rolled back')");
        throw new Error('abort');
      }),
    ).rejects.toThrow('abort');

    expect(await storedValues()).toEqual([]);
    expect(pool.idleCount).toBe(pool.totalCount);
  });
});
