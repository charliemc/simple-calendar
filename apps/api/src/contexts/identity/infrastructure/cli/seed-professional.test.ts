import { PassThrough, type Readable } from 'node:stream';

import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createProvisionProfessional } from '#identity/application/commands/provision-professional.js';
import { createArgon2PasswordHasher } from '#identity/infrastructure/crypto/argon2-password-hasher.js';
import { createPgProfessionalRepository } from '#identity/infrastructure/persistence/pg-professional-repository.js';
import { createPool } from '#shared/infrastructure/database/pool.js';
import { randomUuidGenerator } from '#shared/infrastructure/system/random-uuid-generator.js';
import { isNil } from '#shared/utils/type-checkers.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

import { runSeedProfessional } from './seed-professional.js';

const OLD_PASSWORD = 'first-secret-password';
const NEW_PASSWORD = 'second-secret-password';
const passwordHasher = createArgon2PasswordHasher();

let pool: Pool;

interface StoredProfessional {
  id: string;
  email: string;
  password_hash: string;
}

interface SeedRun {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function collect(stream: PassThrough): () => string {
  const chunks: Buffer[] = [];
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));
  return function read() {
    return Buffer.concat(chunks).toString('utf8');
  };
}

async function seed({
  argv,
  password,
  stdin = new PassThrough(),
}: {
  argv: string[];
  password?: string;
  stdin?: Readable & { isTTY?: boolean };
}): Promise<SeedRun> {
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const readStdout = collect(stdout);
  const readStderr = collect(stderr);

  const exitCode = await runSeedProfessional({
    argv,
    env: isNil(password) ? {} : { SEED_PROFESSIONAL_PASSWORD: password },
    stdin,
    stdout,
    stderr,
    provisionProfessional: createProvisionProfessional({
      professionalRepository: createPgProfessionalRepository(pool),
      passwordHasher,
      idGenerator: randomUuidGenerator,
    }),
  });

  return { exitCode, stdout: readStdout(), stderr: readStderr() };
}

async function storedProfessionals(): Promise<StoredProfessional[]> {
  const { rows } = await pool.query<StoredProfessional>(
    'SELECT id, email, password_hash FROM professionals ORDER BY created_at, email',
  );
  return rows;
}

function expectNoSecrets(run: SeedRun, secrets: string[]): void {
  for (const secret of secrets) {
    expect(run.stdout).not.toContain(secret);
    expect(run.stderr).not.toContain(secret);
  }
}

beforeAll(() => {
  pool = createPool(testDatabaseUrl());
});

beforeEach(async () => {
  await pool.query('TRUNCATE professionals');
});

afterAll(async () => {
  await pool.end();
});

describe('seed:professional', () => {
  it('creates a professional with a normalized email', async () => {
    const run = await seed({ argv: ['--email', ' Owner@Example.com '], password: OLD_PASSWORD });

    expect(run).toMatchObject({ exitCode: 0, stdout: 'Created professional owner@example.com\n' });
    const [professional, ...others] = await storedProfessionals();
    expect(others).toEqual([]);
    expect(professional?.email).toBe('owner@example.com');
    expect(await passwordHasher.verify(OLD_PASSWORD, professional?.password_hash ?? '')).toBe(true);
    expectNoSecrets(run, [OLD_PASSWORD, professional?.password_hash ?? '']);
  });

  it('resets the password when the email already exists', async () => {
    await seed({ argv: ['--email', 'owner@example.com'], password: OLD_PASSWORD });
    const [created] = await storedProfessionals();

    const run = await seed({ argv: ['--email', 'OWNER@example.com'], password: NEW_PASSWORD });

    expect(run).toMatchObject({ exitCode: 0, stdout: 'Updated password for owner@example.com\n' });
    const [updated, ...others] = await storedProfessionals();
    expect(others).toEqual([]);
    expect(updated?.id).toBe(created?.id);
    expect(await passwordHasher.verify(NEW_PASSWORD, updated?.password_hash ?? '')).toBe(true);
    expect(await passwordHasher.verify(OLD_PASSWORD, updated?.password_hash ?? '')).toBe(false);
    expectNoSecrets(run, [NEW_PASSWORD, OLD_PASSWORD, updated?.password_hash ?? '']);
  });

  it('creates a second professional for a different email', async () => {
    await seed({ argv: ['--email', 'owner@example.com'], password: OLD_PASSWORD });

    const run = await seed({ argv: ['--email', 'partner@example.com'], password: NEW_PASSWORD });

    expect(run.exitCode).toBe(0);
    expect((await storedProfessionals()).map(({ email }) => email)).toEqual([
      'owner@example.com',
      'partner@example.com',
    ]);
  });

  it('reads the password from an interactive terminal when the variable is not set', async () => {
    const stdin = Object.assign(new PassThrough(), { isTTY: true });
    stdin.end(`${OLD_PASSWORD}\n`);

    const run = await seed({ argv: ['--email', 'owner@example.com'], stdin });

    expect(run.exitCode).toBe(0);
    expect(run.stdout).toContain('Created professional owner@example.com');
    const [professional] = await storedProfessionals();
    expect(await passwordHasher.verify(OLD_PASSWORD, professional?.password_hash ?? '')).toBe(true);
  });

  it('exits 1 when the terminal input closes before a password is entered', async () => {
    const stdin = Object.assign(new PassThrough(), { isTTY: true });
    stdin.end();

    const run = await seed({ argv: ['--email', 'owner@example.com'], stdin });

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain('No password entered');
    expect(await storedProfessionals()).toEqual([]);
  });

  it.each([
    ['--email is missing', []],
    ['--email has no value', ['--email']],
    ['an unknown option is given', ['--email', 'owner@example.com', '--admin']],
  ])('exits 1 with usage help when %s', async (_case, argv) => {
    const run = await seed({ argv, password: OLD_PASSWORD });

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain('Usage:');
    expect(await storedProfessionals()).toEqual([]);
  });

  it('exits 1 with the descriptive message for an invalid email', async () => {
    const run = await seed({ argv: ['--email', 'not-an-email'], password: OLD_PASSWORD });

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain('Email must be a valid address');
    expect(await storedProfessionals()).toEqual([]);
  });

  it.each([
    ['too short', 'a'.repeat(11)],
    ['too long', 'a'.repeat(129)],
  ])('exits 1 with the policy message for a password that is %s', async (_case, password) => {
    const run = await seed({ argv: ['--email', 'owner@example.com'], password });

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain('Password must have between 12 and 128 characters');
    expectNoSecrets(run, [password]);
    expect(await storedProfessionals()).toEqual([]);
  });

  it('exits 1 when there is no terminal and no password variable', async () => {
    const run = await seed({ argv: ['--email', 'owner@example.com'] });

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain('SEED_PROFESSIONAL_PASSWORD');
    expect(await storedProfessionals()).toEqual([]);
  });
});
