import { createInterface } from 'node:readline/promises';
import type { Readable, Writable } from 'node:stream';
import { parseArgs } from 'node:util';

import {
  createProvisionProfessional,
  type ProvisionProfessional,
} from '#identity/application/commands/provision-professional.js';
import { InvalidEmailError } from '#identity/domain/errors/invalid-email-error.js';
import { PasswordPolicyViolationError } from '#identity/domain/errors/password-policy-violation-error.js';
import { createArgon2PasswordHasher } from '#identity/infrastructure/crypto/argon2-password-hasher.js';
import { createPgProfessionalRepository } from '#identity/infrastructure/persistence/pg-professional-repository.js';
import { loadEnv } from '#shared/infrastructure/config/env.js';
import { createPool } from '#shared/infrastructure/database/pool.js';
import { randomUuidGenerator } from '#shared/infrastructure/system/random-uuid-generator.js';
import type { Nullable } from '#shared/utils/nullable.js';
import { isNil } from '#shared/utils/type-checkers.js';

const PASSWORD_VARIABLE = 'SEED_PROFESSIONAL_PASSWORD';
const USAGE = `Usage: npm run seed:professional -w @simple-calendar/api -- --email <email>

Creates the professional, or resets its password if the email already exists.
The password is read from ${PASSWORD_VARIABLE} or, if unset, prompted in the terminal.
`;

export interface SeedProfessionalOptions {
  argv: string[];
  env: NodeJS.ProcessEnv;
  stdin: Readable & { isTTY?: boolean };
  stdout: Writable;
  stderr: Writable;
  provisionProfessional: ProvisionProfessional;
}

function parseEmail(argv: string[]): Nullable<string> {
  try {
    const { values } = parseArgs({ args: argv, options: { email: { type: 'string' } } });
    return values.email ?? null;
  } catch {
    return null;
  }
}

async function promptPassword({
  stdin,
  stdout,
}: Pick<SeedProfessionalOptions, 'stdin' | 'stdout'>): Promise<Nullable<string>> {
  const prompt = createInterface({ input: stdin, output: stdout });
  // question() never settles if the input closes first (EOF, Ctrl-D, Ctrl-C), so race it.
  const closed = new Promise<null>((resolve) => prompt.once('close', () => resolve(null)));
  try {
    return await Promise.race([prompt.question('Password: '), closed]);
  } finally {
    prompt.close();
  }
}

export async function runSeedProfessional(options: SeedProfessionalOptions): Promise<number> {
  const { argv, stdout, stderr, provisionProfessional } = options;

  const email = parseEmail(argv);
  if (isNil(email)) {
    stderr.write(USAGE);
    return 1;
  }

  const fromEnv = options.env[PASSWORD_VARIABLE];
  if (isNil(fromEnv) && !options.stdin.isTTY) {
    stderr.write(
      `No password source: set ${PASSWORD_VARIABLE} or run in an interactive terminal.\n`,
    );
    return 1;
  }

  const password = fromEnv ?? (await promptPassword(options));
  if (isNil(password)) {
    stderr.write('No password entered.\n');
    return 1;
  }

  try {
    const result = await provisionProfessional({ email, password });
    stdout.write(
      result.outcome === 'created'
        ? `Created professional ${result.email}\n`
        : `Updated password for ${result.email}\n`,
    );
    return 0;
  } catch (error) {
    if (error instanceof InvalidEmailError || error instanceof PasswordPolicyViolationError) {
      stderr.write(`${error.message}\n`);
      return 1;
    }
    // Neither domain nor pg error messages carry the password or its hash.
    stderr.write(`Failed to provision professional: ${(error as Error).message}\n`);
    return 1;
  }
}

if (import.meta.main) {
  const { DATABASE_URL } = loadEnv(process.env);
  const pool = createPool(DATABASE_URL);

  try {
    process.exitCode = await runSeedProfessional({
      argv: process.argv.slice(2),
      env: process.env,
      stdin: process.stdin,
      stdout: process.stdout,
      stderr: process.stderr,
      provisionProfessional: createProvisionProfessional({
        professionalRepository: createPgProfessionalRepository(pool),
        passwordHasher: createArgon2PasswordHasher(),
        idGenerator: randomUuidGenerator,
      }),
    });
  } finally {
    await pool.end();
  }
}
