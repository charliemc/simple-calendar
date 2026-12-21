import type { Pool } from 'pg';

import type { Database } from './database.js';

export interface PgDatabaseDeps {
  pool: Pool;
}

export function pgDatabaseBuilder({ pool }: PgDatabaseDeps): Database {
  return {
    async query(sql, values) {
      const { rows } = await pool.query(sql, values);
      return rows;
    },
  };
}
