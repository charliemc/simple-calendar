import type { Pool, PoolClient } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { createPool, withTransaction } from '../../src/shared/infrastructure/database/pool.js';

function fakePool(failingStatement?: string) {
  const statements: string[] = [];
  const release = vi.fn();
  const client = {
    query: vi.fn(async (statement: string) => {
      statements.push(statement);
      if (statement === failingStatement) throw new Error(`${statement} failed`);
    }),
    on: vi.fn(),
    off: vi.fn(),
    release,
  } as unknown as PoolClient;
  const pool = { connect: vi.fn(async () => client) } as unknown as Pool;

  return { pool, client, statements, release };
}

describe('createPool', () => {
  it('handles idle client errors so they do not crash the process', async () => {
    const pool = createPool('postgresql://postgres:postgres@localhost:5432/simple_calendar_test');

    expect(pool.listenerCount('error')).toBeGreaterThan(0);
    await pool.end();
  });
});

describe('withTransaction', () => {
  it('commits, returns the result, and releases the client on success', async () => {
    const { pool, client, statements, release } = fakePool();

    const result = await withTransaction(pool, async (received) => {
      expect(received).toBe(client);
      return 'done';
    });

    expect(result).toBe('done');
    expect(statements).toEqual(['BEGIN', 'COMMIT']);
    expect(release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('rolls back, rethrows the original error, and releases the client on failure', async () => {
    const { pool, statements, release } = fakePool();
    const failure = new Error('work failed');

    await expect(
      withTransaction(pool, async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(statements).toEqual(['BEGIN', 'ROLLBACK']);
    expect(release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('keeps the original error and discards the client when ROLLBACK also fails', async () => {
    const { pool, release } = fakePool('ROLLBACK');
    const failure = new Error('work failed');

    await expect(
      withTransaction(pool, async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(release).toHaveBeenCalledExactlyOnceWith(true);
  });
});
