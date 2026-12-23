import { type Express, Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import request from 'supertest';

import { silenceConsoleError } from '#test-support/console.js';

import { createApp } from './create-app.js';

let app: Express;

beforeAll(() => {
  app = createApp({ healthChecks: [], routers: [] });
});

afterEach(() => {
  vi.restoreAllMocks();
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

    const response = await request(createApp({ healthChecks: [], routers: [throwingRouter] })).get(
      '/boom',
    );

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
