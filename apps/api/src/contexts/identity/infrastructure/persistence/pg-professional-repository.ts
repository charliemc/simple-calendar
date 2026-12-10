import type { Pool } from 'pg';

import type { ProfessionalRepository } from '#identity/domain/professional-repository.js';
import { isNil } from '#shared/utils/type-checkers.js';

import { type ProfessionalRow, toProfessional } from './professional-row.js';

export interface PgProfessionalRepositoryDeps {
  pool: Pool;
}

export function pgProfessionalRepositoryBuilder({
  pool,
}: PgProfessionalRepositoryDeps): ProfessionalRepository {
  return {
    async findByEmail(email) {
      const { rows } = await pool.query<ProfessionalRow>(
        'SELECT id, email, name, password_hash FROM professionals WHERE email = $1',
        [email],
      );
      const row = rows[0];
      if (isNil(row)) return null;

      return toProfessional(row);
    },

    async save({ id, email, name, passwordHash }) {
      await pool.query(
        `INSERT INTO professionals (id, email, name, password_hash)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE
         SET email = EXCLUDED.email, name = EXCLUDED.name, password_hash = EXCLUDED.password_hash,
             updated_at = now()`,
        [id, email, name, passwordHash],
      );
    },
  };
}
