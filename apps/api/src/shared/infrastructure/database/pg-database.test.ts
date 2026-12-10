import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { testDatabaseUrl } from '#test-support/test-database.js';

import type { Database } from './database.js';
import { pgDatabaseBuilder } from './pg-database.js';
import { createPool } from './pool.js';

interface ProbeRow {
  value: string;
}

let pool: Pool;
let database: Database;

beforeAll(async () => {
  pool = createPool(testDatabaseUrl());
  database = pgDatabaseBuilder({ pool });
  await pool.query('CREATE TABLE IF NOT EXISTS query_probe (value text NOT NULL)');
});

beforeEach(async () => {
  await pool.query('TRUNCATE query_probe');
});

afterAll(async () => {
  await pool.query('DROP TABLE IF EXISTS query_probe');
  await pool.end();
});

describe('PgDatabase query', () => {
  it('returns every matching row', async () => {
    await pool.query("INSERT INTO query_probe VALUES ('a'), ('b')");

    const rows = await database.query<ProbeRow>(
      'SELECT value FROM query_probe WHERE value <> $1 ORDER BY value',
      ['c'],
    );

    expect(rows).toEqual([{ value: 'a' }, { value: 'b' }]);
  });

  it('returns an empty list when nothing matches', async () => {
    expect(await database.query<ProbeRow>('SELECT value FROM query_probe')).toEqual([]);
  });

  it('persists writes', async () => {
    await database.query('INSERT INTO query_probe VALUES ($1)', ['written']);

    const { rows } = await pool.query<ProbeRow>('SELECT value FROM query_probe');
    expect(rows).toEqual([{ value: 'written' }]);
  });
});
