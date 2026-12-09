import { createProfessional, type Professional } from '#identity/domain/professional.js';

/** A `professionals` row as the repository selects it. */
export interface ProfessionalRow {
  id: string;
  email: string;
  password_hash: string;
}

export function toProfessional(row: ProfessionalRow): Professional {
  return createProfessional({ id: row.id, email: row.email, passwordHash: row.password_hash });
}
