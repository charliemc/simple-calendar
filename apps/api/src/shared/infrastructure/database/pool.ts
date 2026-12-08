import { Pool, type PoolClient } from 'pg';

const CONNECTION_TIMEOUT_MS = 5_000;

function logConnectionError(error: Error): void {
  console.error(`PostgreSQL connection error: ${error.message}`);
}

export function createPool(databaseUrl: string): Pool {
  const pool = new Pool({
    connectionString: databaseUrl,
    // Without a timeout, an unreachable host would leave requests (e.g. /health) hanging.
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  });

  // An unhandled 'error' event from an idle client would crash the process.
  pool.on('error', logConnectionError);

  return pool;
}

export async function withTransaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  // The pool does not listen for errors on checked-out clients.
  client.on('error', logConnectionError);
  let isClientBroken = false;

  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      // Keep the original error; a client that cannot roll back must not be reused.
      isClientBroken = true;
      logConnectionError(rollbackError as Error);
    }
    throw error;
  } finally {
    client.off('error', logConnectionError);
    client.release(isClientBroken);
  }
}
