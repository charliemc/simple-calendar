import { StatusCodes } from 'http-status-codes';
import request from 'supertest';

import { createApp } from '#http-server/create-app.js';
import {
  type PostgresClient,
  postgresClientBuilder,
} from '#shared/database/postgres/postgres-client.js';
import { silenceConsoleError } from '#test-support/console.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

let postgres: PostgresClient;

/** Builds a client whose connections are refused, since nothing listens on port 1. */
function unreachablePostgresBuilder(): PostgresClient {
  return postgresClientBuilder({
    config: { url: 'postgresql://secret:hunter2@127.0.0.1:1/nowhere_test' },
  });
}

beforeAll(() => {
  postgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await postgres.close();
});

describe('GET /health', () => {
  it('returns 200 when PostgreSQL is reachable', async () => {
    const app = createApp({ healthChecks: [postgres], routers: [] });

    const response = await request(app).get('/health');

    expect(response.status).toBe(StatusCodes.OK);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('returns 503 without leaking connection details when a health check fails', async () => {
    silenceConsoleError();
    const unreachablePostgres = unreachablePostgresBuilder();

    const response = await request(
      createApp({ healthChecks: [postgres, unreachablePostgres], routers: [] }),
    ).get('/health');

    expect(response.status).toBe(StatusCodes.SERVICE_UNAVAILABLE);
    expect(response.body).toEqual({ status: 'error', database: 'down' });
    await unreachablePostgres.close();
  });
});
