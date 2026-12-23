import { Pool, type PoolClient } from 'pg';

import { isEmpty } from '#shared/utils/array.js';

import type { PostgresDatabase } from './postgres-database.js';
import { TransactionFailedError } from './transaction-failed-error.js';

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

async function runInTransaction<T>(
  connection: PoolClient,
  work: (transaction: PostgresDatabase) => Promise<T>,
): Promise<T> {
  const failures: unknown[] = [];

  async function recordFailure<R>(operation: () => Promise<R>): Promise<R> {
    try {
      return await operation();
    } catch (error) {
      failures.push(error);
      throw error;
    }
  }

  const transaction: PostgresDatabase = {
    async query(sql, values) {
      const { rows } = await recordFailure(() => connection.query(sql, values));
      return rows;
    },

    async transaction(nestedWork) {
      return recordFailure(() => nestedWork(transaction));
    },
  };

  const result = await work(transaction);
  // PostgreSQL answers ROLLBACK, without an error, to the COMMIT of a transaction with a failed query.
  if (!isEmpty(failures)) throw new TransactionFailedError({ cause: failures[0] });
  return result;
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

    async transaction(work) {
      const connection = await pool.connect();
      // The pool does not listen for errors on checked-out connections.
      connection.on('error', logConnectionError);
      let isConnectionBroken = false;

      try {
        await connection.query('BEGIN');
        const result = await runInTransaction(connection, work);
        await connection.query('COMMIT');
        return result;
      } catch (error) {
        try {
          await connection.query('ROLLBACK');
        } catch (rollbackError) {
          // Keep the original error; a connection that cannot roll back must not be reused.
          isConnectionBroken = true;
          logConnectionError(rollbackError as Error);
        }
        throw error;
      } finally {
        connection.off('error', logConnectionError);
        connection.release(isConnectionBroken);
      }
    },

    async ping() {
      await pool.query('SELECT 1');
    },

    async close() {
      await pool.end();
    },
  };
}
