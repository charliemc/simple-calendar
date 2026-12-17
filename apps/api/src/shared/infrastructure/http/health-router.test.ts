import { StatusCodes } from 'http-status-codes';
import type { Pool } from 'pg';
import request from 'supertest';

import { pgDatabaseBuilder } from '#shared/infrastructure/database/pg-database.js';
import { createPool } from '#shared/infrastructure/database/pool.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

import { createApp } from './create-app.js';

let pool: Pool;

/** Mutes `console.error` during an expected log and returns the spy to assert on. */
function silenceConsoleError() {
  return vi.spyOn(console, 'error').mockImplementation(() => {});
}

/** Builds a pool whose connections are refused, since nothing listens on port 1. */
function createUnreachablePool(): Pool {
  return createPool('postgresql://secret:hunter2@127.0.0.1:1/nowhere_test');
}

beforeAll(() => {
  pool = createPool(testDatabaseUrl());
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await pool.end();
});

describe('GET /health', () => {
  it('returns 200 when PostgreSQL is reachable', async () => {
    const app = createApp({ database: pgDatabaseBuilder({ pool }), routers: [] });

    const response = await request(app).get('/health');

    expect(response.status).toBe(StatusCodes.OK);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('returns 503 without leaking connection details when the database is down', async () => {
    silenceConsoleError();
    const unreachablePool = createUnreachablePool();

    const response = await request(
      createApp({ database: pgDatabaseBuilder({ pool: unreachablePool }), routers: [] }),
    ).get('/health');

    expect(response.status).toBe(StatusCodes.SERVICE_UNAVAILABLE);
    expect(response.body).toEqual({ status: 'error', database: 'down' });
    await unreachablePool.end();
  });
});
