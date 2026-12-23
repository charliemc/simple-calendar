import type { Express } from 'express';
import { StatusCodes } from 'http-status-codes';
import request from 'supertest';

import {
  type PostgresClient,
  postgresClientBuilder,
} from '#shared/database/postgres/postgres-client.js';
import { composeTestApp } from '#test-support/app.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

const CREDENTIALS = { email: 'owner@example.com', password: 'correct horse battery staple' };

let postgres: PostgresClient;
let app: Express;

beforeAll(() => {
  postgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });
  app = composeTestApp({ postgres });
});

beforeEach(async () => {
  await postgres.query('TRUNCATE professionals');
});

afterAll(async () => {
  await postgres.close();
});

async function signUp(): Promise<void> {
  await request(app)
    .post('/auth/signup')
    .send({ name: 'Ada Lovelace', ...CREDENTIALS });
}

describe('POST /auth/login', () => {
  it('answers 200 with the token and its expiry', async () => {
    await signUp();

    const response = await request(app).post('/auth/login').send(CREDENTIALS);

    expect(response.status).toBe(StatusCodes.OK);
    expect(response.body).toEqual({ token: expect.any(String), expiresAt: expect.any(String) });
  });

  it('answers the same 401 for an unknown email and for a wrong password', async () => {
    await signUp();

    const unknownEmail = await request(app)
      .post('/auth/login')
      .send({ ...CREDENTIALS, email: 'nobody@example.com' });
    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ ...CREDENTIALS, password: 'wrong horse battery staple' });

    expect(unknownEmail.status).toBe(StatusCodes.UNAUTHORIZED);
    expect(unknownEmail.body).toEqual({
      error: { status: StatusCodes.UNAUTHORIZED, message: expect.any(String) },
    });
    expect(wrongPassword.status).toBe(StatusCodes.UNAUTHORIZED);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('answers 400 with a detail per missing or wrong-typed field, without echoing the submitted values', async () => {
    const response = await request(app)
      .post('/auth/login')
      .send({ email: ['leaked-email'] });

    expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    expect(response.body).toEqual({
      error: {
        status: StatusCodes.BAD_REQUEST,
        message: expect.any(String),
        details: [
          { field: 'email', message: expect.any(String) },
          { field: 'password', message: expect.any(String) },
        ],
      },
    });
    expect(response.text).not.toContain('leaked-email');
  });

  it('answers 400 for a malformed email, without echoing the submitted values', async () => {
    const response = await request(app)
      .post('/auth/login')
      .send({ email: 'leaked-email', password: 'leaked-password' });

    expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    expect(response.body.error.details).toEqual([{ field: 'email', message: expect.any(String) }]);
    expect(response.text).not.toMatch(/leaked-(email|password)/);
  });

  it('answers 200 whatever the casing of the email', async () => {
    await signUp();

    const response = await request(app)
      .post('/auth/login')
      .send({ ...CREDENTIALS, email: 'Owner@Example.com' });

    expect(response.status).toBe(StatusCodes.OK);
  });
});
