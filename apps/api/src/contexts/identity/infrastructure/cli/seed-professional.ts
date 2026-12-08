import { createInterface } from 'node:readline/promises';
import type { Readable, Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { loadEnv } from '../../../../shared/infrastructure/config/env.js';
import { createPool } from '../../../../shared/infrastructure/database/pool.js';
import { randomUuidGenerator } from '../../../../shared/infrastructure/system/random-uuid-generator.js';
import {
  createProvisionProfessional,
  type ProvisionProfessional,
} from '../../application/commands/provision-professional.js';
import { InvalidEmailError, PasswordPolicyViolationError } from '../../domain/errors.js';
import { createScryptPasswordHasher } from '../crypto/scrypt-password-hasher.js';
import { createPgProfessionalRepository } from '../persistence/pg-professional-repository.js';
import { isNil } from '../../../../shared/utils/type-checkers.js';

const PASSWORD_VARIABLE = 'SEED_PROFESSIONAL_PASSWORD';
const USAGE = `Usage: npm run seed:professional -w @simple-calendar/api -- --email <email>

Creates the professional, or resets its password if the email already exists.
The password is read from ${PASSWORD_VARIABLE} or, if unset, prompted in the terminal.
`;

export interface SeedProfessionalOptions {
  /** Command-line arguments after the script path. */
  argv: string[];
  env: NodeJS.ProcessEnv;
  stdin: Readable & { isTTY?: boolean };
  stdout: Writable;
  stderr: Writable;
  provisionProfessional: ProvisionProfessional;
}

function parseEmail(argv: string[]): string | null {
  try {
    const { values } = parseArgs({ args: argv, options: { email: { type: 'string' } } });
    return values.email ?? null;
  } catch {
    // Unknown options or a missing option value.
    return null;
  }
}

async function readPassword({
  env,
  stdin,
  stdout,
}: Pick<SeedProfessionalOptions, 'env' | 'stdin' | 'stdout'>): Promise<string | null> {
  const fromEnv = env[PASSWORD_VARIABLE];
  if (!isNil(fromEnv)) return fromEnv;
  if (!stdin.isTTY) return null;

  // The prompt is visible on purpose: the script is run manually by the owner.
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    return await prompt.question('Password: ');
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

  const password = await readPassword(options);
  if (isNil(password)) {
    stderr.write(
      `No password source: set ${PASSWORD_VARIABLE} or run in an interactive terminal.\n`,
    );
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
        professionals: createPgProfessionalRepository(pool),
        passwordHasher: createScryptPasswordHasher(),
        idGenerator: randomUuidGenerator,
      }),
    });
  } finally {
    await pool.end();
  }
}
