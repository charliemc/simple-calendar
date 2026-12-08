import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { testDatabaseUrl } from '../../../../../test-support/test-database.js';
import { createProfessionalId } from '../../../../shared/domain/professional-id.js';
import { createPool } from '../../../../shared/infrastructure/database/pool.js';
import { isNil } from '../../../../shared/utils/type-checkers.js';
import { createEmail } from '../../domain/email.js';
import { changePassword, createProfessional } from '../../domain/professional.js';
import type { ProfessionalRepository } from '../../domain/professional-repository.js';
import { createPgProfessionalRepository } from './pg-professional-repository.js';

let pool: Pool;
let repository: ProfessionalRepository;

const professional = createProfessional({
  id: createProfessionalId('0f8fad5b-d9cb-469f-a165-70867728950e'),
  email: createEmail('owner@example.com'),
  passwordHash: 'hash-1',
});

async function timestamps(): Promise<{ created_at: Date; updated_at: Date }> {
  const { rows } = await pool.query<{ created_at: Date; updated_at: Date }>(
    'SELECT created_at, updated_at FROM professionals WHERE id = $1',
    [professional.id],
  );
  if (isNil(rows[0])) throw new Error('professional not found');
  return rows[0];
}

beforeAll(() => {
  pool = createPool(testDatabaseUrl());
  repository = createPgProfessionalRepository(pool);
});

beforeEach(async () => {
  await pool.query('TRUNCATE professionals');
});

afterAll(async () => {
  await pool.end();
});

describe('PgProfessionalRepository', () => {
  it('returns null when no professional has the email', async () => {
    expect(await repository.findByEmail(createEmail('nobody@example.com'))).toBeNull();
  });

  it('inserts a professional and finds it by email', async () => {
    await repository.save(professional);

    expect(await repository.findByEmail(createEmail('owner@example.com'))).toEqual(professional);
  });

  it('updates an existing professional by id and bumps updated_at', async () => {
    await repository.save(professional);
    // Back-date the row so the bump is observable regardless of clock resolution.
    await pool.query(
      "UPDATE professionals SET created_at = now() - interval '1 day', updated_at = now() - interval '1 day'",
    );
    const before = await timestamps();

    await repository.save(changePassword(professional, 'hash-2'));

    const after = await timestamps();
    expect(await repository.findByEmail(professional.email)).toEqual({
      ...professional,
      passwordHash: 'hash-2',
    });
    expect(after.created_at).toEqual(before.created_at);
    expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
  });

  it('surfaces the unique violation when another id uses the same email', async () => {
    await repository.save(professional);

    await expect(
      repository.save({
        ...professional,
        id: createProfessionalId('7c9e6679-7425-40de-944b-e07fc1f90ae7'),
      }),
    ).rejects.toThrow(expect.objectContaining({ constraint: 'professionals_email_unique' }));
  });
});
