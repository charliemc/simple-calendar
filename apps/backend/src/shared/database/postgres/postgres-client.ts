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

function logConnectionError(error: Error): void {
  console.error(`PostgreSQL connection error: ${error.message}`);
}

export function postgresClientBuilder({ config }: PostgresClientDeps): PostgresClient {
  const pool = new Pool({
    connectionString: config.url,
    // Without a timeout, an unreachable host would leave requests (e.g. /health) hanging.
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  });

  // An unhandled 'error' event from an idle connection would crash the process.
  pool.on('error', logConnectionError);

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
