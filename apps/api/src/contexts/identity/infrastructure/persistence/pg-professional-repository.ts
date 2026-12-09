import type { Pool } from 'pg';

import type { ProfessionalRepository } from '#identity/domain/professional-repository.js';
import { isNil } from '#shared/utils/type-checkers.js';

import { type ProfessionalRow, toProfessional } from './professional-row.js';

export function createPgProfessionalRepository(pool: Pool): ProfessionalRepository {
  return {
    async findByEmail(email) {
      const { rows } = await pool.query<ProfessionalRow>(
        'SELECT id, email, password_hash FROM professionals WHERE email = $1',
        [email],
      );
      const row = rows[0];
      if (isNil(row)) return null;

      return toProfessional(row);
    },

    async save({ id, email, passwordHash }) {
      await pool.query(
        `INSERT INTO professionals (id, email, password_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE
         SET email = EXCLUDED.email, password_hash = EXCLUDED.password_hash, updated_at = now()`,
        [id, email, passwordHash],
      );
    },
  };
}
