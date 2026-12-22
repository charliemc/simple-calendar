import type { Express } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { Pool } from 'pg';
import request from 'supertest';

import { pgDatabaseBuilder } from '#shared/database/pg-database.js';
import { createPool } from '#shared/database/pool.js';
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

/**
 * Makes the pool hold `count` open connections, so that many requests reach the database at once.
 * With a single one, the first request finishes while the others are still connecting.
 */
async function openConnections(count: number): Promise<void> {
  await Promise.all(Array.from({ length: count }, () => pool.query('SELECT 1')));
}

describe('POST /auth/signup', () => {
  it('answers 201 with the new id', async () => {
    const response = await request(app).post('/auth/signup').send(VALID_BODY);

    expect(response.status).toBe(StatusCodes.CREATED);
    expect(response.body).toEqual({ id: expect.any(String) });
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

  it('answers 409 for an email that is already registered', async () => {
    await request(app).post('/auth/signup').send(VALID_BODY);

    const response = await request(app).post('/auth/signup').send(VALID_BODY);

    expect(response.status).toBe(StatusCodes.CONFLICT);
    expect(response.body).toEqual({
      error: { status: StatusCodes.CONFLICT, message: expect.any(String) },
    });
  });

  it('answers one 201 and 409 to the rest for concurrent signups with the same email', async () => {
    const signups = 5;
    await openConnections(signups);

    const responses = await Promise.all(
      Array.from({ length: signups }, () => request(app).post('/auth/signup').send(VALID_BODY)),
    );

    expect(responses.map(({ status }) => status).sort()).toEqual([
      StatusCodes.CREATED,
      StatusCodes.CONFLICT,
      StatusCodes.CONFLICT,
      StatusCodes.CONFLICT,
      StatusCodes.CONFLICT,
    ]);
  });
});
