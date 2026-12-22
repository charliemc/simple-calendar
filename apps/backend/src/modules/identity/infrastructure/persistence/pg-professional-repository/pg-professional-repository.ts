import { DatabaseError } from 'pg';

import { EmailAlreadyRegisteredError } from '#modules/identity/domain/professional/errors/email-already-registered-error.js';
import type { ProfessionalRepository } from '#modules/identity/domain/professional/ports/professional-repository.js';
import type { Database } from '#shared/database/database.js';
import { isNil } from '#shared/utils/type-checkers.js';

import { type ProfessionalRow, toProfessional } from './professional-row.js';

export interface PgProfessionalRepositoryDeps {
  database: Database;
}

export function pgProfessionalRepositoryBuilder({
  database,
}: PgProfessionalRepositoryDeps): ProfessionalRepository {
  return {
    async findByEmail(email) {
      const [row] = await database.query<ProfessionalRow>(
        'SELECT id, email, name, password_hash FROM professionals WHERE email = $1',
        [email],
      );
      return isNil(row) ? null : toProfessional(row);
    },

    async save({ id, email, name, passwordHash }) {
      try {
        await database.query(
          `INSERT INTO professionals (id, email, name, password_hash)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (id) DO UPDATE
           SET email = EXCLUDED.email, name = EXCLUDED.name, password_hash = EXCLUDED.password_hash,
               updated_at = now()`,
          [id, email, name, passwordHash],
        );
      } catch (error) {
        if (error instanceof DatabaseError && error.constraint === 'professionals_email_unique') {
          throw new EmailAlreadyRegisteredError();
        }
        throw error;
      }
    },
  };
}
