import type { Express } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { Pool } from 'pg';
import request from 'supertest';

import { createId } from '#shared/domain/id.js';
import { pgDatabaseBuilder } from '#shared/infrastructure/database/pg-database.js';
import { createPool } from '#shared/infrastructure/database/pool.js';
import { composeTestApp } from '#test-support/app.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

const VALID_BODY = {
  name: 'Ada Lovelace',
  email: 'owner@example.com',
  password: 'correct horse battery staple',
};

let pool: Pool;
let app: Express;

beforeAll(() => {
  pool = createPool(testDatabaseUrl());
  app = composeTestApp({ database: pgDatabaseBuilder({ pool }) });
});

beforeEach(async () => {
  await pool.query('TRUNCATE professionals');
});

afterAll(async () => {
  await pool.end();
});

describe('POST /auth/signup', () => {
  it('answers 201 with a generated id, ignoring a client-sent one', async () => {
    const clientId = '0f8fad5b-d9cb-469f-a165-70867728950e';

    const response = await request(app)
      .post('/auth/signup')
      .send({ ...VALID_BODY, id: clientId });

    expect(response.status).toBe(StatusCodes.CREATED);
    expect(response.body).toEqual({ id: expect.any(String) });
    expect(() => createId(response.body.id)).not.toThrow();
    expect(response.body.id).not.toBe(clientId);
  });

  it('answers 400 with every invalid value in details', async () => {
    const response = await request(app)
      .post('/auth/signup')
      .send({ name: '   ', email: 'bad', password: 'short' });

    expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    expect(response.body).toEqual({
      error: {
        status: StatusCodes.BAD_REQUEST,
        message: expect.any(String),
        details: [
          { field: 'email', message: expect.any(String) },
          { field: 'name', message: expect.any(String) },
          { field: 'password', message: expect.any(String) },
        ],
      },
    });
  });

  it('answers 400 with a detail per field of the wrong type', async () => {
    const response = await request(app)
      .post('/auth/signup')
      .send({ name: 42, password: VALID_BODY.password });

    expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    expect(response.body).toEqual({
      error: {
        status: StatusCodes.BAD_REQUEST,
        message: expect.any(String),
        details: [
          { field: 'name', message: expect.any(String) },
          { field: 'email', message: expect.any(String) },
        ],
      },
    });
  });

  it('answers 400 with the three fields when the body is missing', async () => {
    const response = await request(app).post('/auth/signup');

    expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    expect(response.body.error.details).toEqual([
      { field: 'name', message: expect.any(String) },
      { field: 'email', message: expect.any(String) },
      { field: 'password', message: expect.any(String) },
    ]);
  });

  it('answers 400 for a password of 129 characters', async () => {
    const response = await request(app)
      .post('/auth/signup')
      .send({ ...VALID_BODY, password: 'a'.repeat(129) });

    expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    expect(response.body.error.details).toEqual([
      { field: 'password', message: expect.any(String) },
    ]);
  });

  it('never echoes a submitted value in a 400', async () => {
    const submitted = {
      name: 'leaked-name'.repeat(10),
      email: 'leaked-email',
      password: 'leaked-pass',
    };

    const response = await request(app).post('/auth/signup').send(submitted);

    expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    expect(response.body.error.details).toHaveLength(3);
    expect(response.text).not.toMatch(/leaked-(name|email|pass)/);
  });
});
