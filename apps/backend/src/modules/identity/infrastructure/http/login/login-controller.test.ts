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
});
