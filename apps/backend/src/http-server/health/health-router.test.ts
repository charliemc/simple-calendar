import { StatusCodes } from 'http-status-codes';
import request from 'supertest';

import { createApp } from '#http-server/create-app.js';
import { postgresClientBuilder } from '#shared/database/postgres/postgres-client.js';
import { silenceConsoleError } from '#test-support/console.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

/** Nothing listens on port 1, so its connections are refused. */
const UNREACHABLE_DATABASE_URL = 'postgresql://secret:hunter2@127.0.0.1:1/nowhere_test';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /health', () => {
  it('returns 200 when PostgreSQL is reachable', async () => {
    const postgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });
    const app = createApp({ healthChecks: [postgres], routers: [] });

    const response = await request(app).get('/health');

    expect(response.status).toBe(StatusCodes.OK);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
    await postgres.close();
  });

  it('returns 503 without leaking connection details when a health check fails', async () => {
    silenceConsoleError();
    const postgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });
    const unreachablePostgres = postgresClientBuilder({
      config: { url: UNREACHABLE_DATABASE_URL },
    });
    const app = createApp({ healthChecks: [postgres, unreachablePostgres], routers: [] });

    const response = await request(app).get('/health');

    expect(response.status).toBe(StatusCodes.SERVICE_UNAVAILABLE);
    expect(response.body).toEqual({ status: 'error', database: 'down' });
    await postgres.close();
    await unreachablePostgres.close();
  });
});
