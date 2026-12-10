import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { testDatabaseUrl } from '#test-support/test-database.js';

import { createPool } from './pool.js';
import { query, queryOne } from './query.js';

interface ProbeRow {
  value: string;
}

let pool: Pool;

beforeAll(async () => {
  pool = createPool(testDatabaseUrl());
  await pool.query('CREATE TABLE IF NOT EXISTS query_probe (value text NOT NULL)');
});

beforeEach(async () => {
  await pool.query('TRUNCATE query_probe');
});

afterAll(async () => {
  await pool.query('DROP TABLE IF EXISTS query_probe');
  await pool.end();
});

describe('query', () => {
  it('returns every matching row', async () => {
    await pool.query("INSERT INTO query_probe VALUES ('a'), ('b')");

    const rows = await query<ProbeRow>(pool, 'SELECT value FROM query_probe ORDER BY value');

    expect(rows).toEqual([{ value: 'a' }, { value: 'b' }]);
  });

  it('returns an empty list when nothing matches', async () => {
    expect(await query<ProbeRow>(pool, 'SELECT value FROM query_probe')).toEqual([]);
  });
});

describe('queryOne', () => {
  it('returns the matching row', async () => {
    await pool.query("INSERT INTO query_probe VALUES ('a'), ('b')");

    const row = await queryOne<ProbeRow>(pool, 'SELECT value FROM query_probe WHERE value = $1', [
      'b',
    ]);

    expect(row).toEqual({ value: 'b' });
  });

  it('returns null when nothing matches', async () => {
    expect(await queryOne<ProbeRow>(pool, 'SELECT value FROM query_probe')).toBeNull();
  });
});
