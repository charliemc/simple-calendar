import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatusCodes } from 'http-status-codes';
import { errorHandler } from '../../src/shared/infrastructure/http/create-app.js';

function appThrowing(error: Error) {
  const app = express();
  app.get('/boom', async () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('errorHandler', () => {
  it('logs unexpected errors and answers a generic JSON 500', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(appThrowing(new Error('internal detail'))).get('/boom');

    expect(response.status).toBe(StatusCodes.INTERNAL_SERVER_ERROR);
    expect(response.body).toEqual({ error: 'Internal Server Error' });
    expect(log).toHaveBeenCalledWith(expect.stringContaining('internal detail'));
  });

  it('preserves the status of client errors raised by body parsing', async () => {
    const app = express();
    app.use(express.json({ limit: '10b' }));
    app.use(errorHandler);

    const response = await request(app).post('/').send({ value: 'far too long for the limit' });

    expect(response.status).toBe(StatusCodes.REQUEST_TOO_LONG);
    expect(response.body).toEqual({ error: 'Payload Too Large' });
  });
});
