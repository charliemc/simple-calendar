import { Pool } from 'pg';

import type { PostgresDatabase } from './postgres-database.js';

const CONNECTION_TIMEOUT_MS = 5_000;

export interface PostgresClient extends PostgresDatabase {
  ping(): Promise<void>;
  close(): Promise<void>;
}

export interface PostgresClientConfig {
  url: string;
}

export interface PostgresClientDeps {
  config: PostgresClientConfig;
}

export function postgresClientBuilder({ config }: PostgresClientDeps): PostgresClient {
  const pool = createPool();

  function createPool(): Pool {
    return new Pool({
      connectionString: config.url,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    }).on('error', (error) => {
      console.error(`PostgreSQL connection error: ${error.message}`);
    });
  }

  return {
    async query(sql, values) {
      const { rows } = await pool.query(sql, values);
      return rows;
    },

    async ping() {
      await pool.query('SELECT 1');
    },

    async close() {
      await pool.end();
    },
  };
}
