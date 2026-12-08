import type { Pool } from 'pg';

import { createProfessionalId } from '../../../../shared/domain/professional-id.js';
import { isNil } from '../../../../shared/utils/type-checkers.js';
import { createEmail } from '../../domain/email.js';
import { createProfessional } from '../../domain/professional.js';
import type { ProfessionalRepository } from '../../domain/professional-repository.js';

interface ProfessionalRow {
  id: string;
  email: string;
  password_hash: string;
}

export function createPgProfessionalRepository(pool: Pool): ProfessionalRepository {
  return {
    async findByEmail(email) {
      const { rows } = await pool.query<ProfessionalRow>(
        'SELECT id, email, password_hash FROM professionals WHERE email = $1',
        [email],
      );
      const row = rows[0];
      if (isNil(row)) return null;

      return createProfessional({
        id: createProfessionalId(row.id),
        email: createEmail(row.email),
        passwordHash: row.password_hash,
      });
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
