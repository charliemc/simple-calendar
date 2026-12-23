import { DatabaseError } from 'pg';

import { EmailAlreadyRegisteredError } from '#modules/identity/domain/professional/errors/email-already-registered-error.js';
import type { ProfessionalRepository } from '#modules/identity/domain/professional/ports/professional-repository.js';
import { IdAlreadyInUseError } from '#modules/shared/domain/errors/id-already-in-use-error.js';
import type { PostgresDatabase } from '#shared/database/postgres/postgres-database.js';
import { isNil } from '#shared/utils/type-checkers.js';

import { type ProfessionalRow, toProfessional } from './professional-row.js';

export interface PgProfessionalRepositoryDeps {
  postgres: PostgresDatabase;
}

export function pgProfessionalRepositoryBuilder({
  postgres,
}: PgProfessionalRepositoryDeps): ProfessionalRepository {
  return {
    async findByEmail(email) {
      const [row] = await postgres.query<ProfessionalRow>(
        'SELECT id, email, name, password_hash FROM professionals WHERE email = $1',
        [email],
      );
      return isNil(row) ? null : toProfessional(row);
    },

    async save({ id, email, name, passwordHash }) {
      try {
        await postgres.query(
          'INSERT INTO professionals (id, email, name, password_hash) VALUES ($1, $2, $3, $4)',
          [id, email, name, passwordHash],
        );
      } catch (error) {
        if (error instanceof DatabaseError && error.constraint === 'professionals_email_unique') {
          throw new EmailAlreadyRegisteredError();
        }
        if (error instanceof DatabaseError && error.constraint === 'professionals_pkey') {
          throw new IdAlreadyInUseError();
        }
        throw error;
      }
    },
  };
}
