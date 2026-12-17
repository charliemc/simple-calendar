import { type Express, Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { Pool } from 'pg';
import request from 'supertest';

import { pgDatabaseBuilder } from '#shared/infrastructure/database/pg-database.js';
import { createPool } from '#shared/infrastructure/database/pool.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

import { createApp } from './create-app.js';

let pool: Pool;
let app: Express;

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
  app = createApp({ database: pgDatabaseBuilder({ pool }), routers: [] });
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await pool.end();
});

describe('GET /health', () => {
  it('returns 200 when PostgreSQL is reachable', async () => {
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

describe('fallback handlers', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    const response = await request(app).get('/unknown');

    expect(response.status).toBe(StatusCodes.NOT_FOUND);
    expect(response.body).toEqual({
      error: { status: StatusCodes.NOT_FOUND, message: expect.any(String) },
    });
  });

  it('returns a JSON 400 for a malformed JSON body without echoing it', async () => {
    const body = '{"password": hunter2}';

    const response = await request(app)
      .post('/anything')
      .set('Content-Type', 'application/json')
      .send(body);

    expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    expect(response.body).toEqual({
      error: { status: StatusCodes.BAD_REQUEST, message: expect.any(String) },
    });
    expect(JSON.stringify(response.body)).not.toContain('hunter2');
  });

  it('answers an oversized body with its status and the parser message', async () => {
    const response = await request(app)
      .post('/anything')
      .send({ value: 'x'.repeat(200 * 1024) });

    expect(response.status).toBe(StatusCodes.REQUEST_TOO_LONG);
    expect(response.body).toEqual({
      error: { status: StatusCodes.REQUEST_TOO_LONG, message: expect.any(String) },
    });
  });

  it('logs an unexpected error and answers a generic JSON 500 without its details', async () => {
    const log = silenceConsoleError();
    const failure = new Error('internal detail');
    const throwingRouter = Router();
    throwingRouter.get('/boom', async () => {
      throw failure;
    });

    const response = await request(
      createApp({ database: pgDatabaseBuilder({ pool }), routers: [throwingRouter] }),
    ).get('/boom');

    expect(response.status).toBe(StatusCodes.INTERNAL_SERVER_ERROR);
    expect(response.body).toEqual({
      error: {
        status: StatusCodes.INTERNAL_SERVER_ERROR,
        message: expect.any(String),
      },
    });
    expect(JSON.stringify(response.body)).not.toContain(failure.message);
    expect(log).toHaveBeenCalledWith(failure.stack);
  });
});
