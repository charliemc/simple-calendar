import type { Pool, QueryResultRow } from 'pg';

import type { Nullable } from '#shared/utils/nullable.js';

export async function query<T extends QueryResultRow>(
  pool: Pool,
  text: string,
  values?: unknown[],
): Promise<T[]> {
  const { rows } = await pool.query<T>(text, values);
  return rows;
}

export async function queryOne<T extends QueryResultRow>(
  pool: Pool,
  text: string,
  values?: unknown[],
): Promise<Nullable<T>> {
  const [row] = await query<T>(pool, text, values);
  return row ?? null;
}
