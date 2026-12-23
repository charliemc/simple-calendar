import {
  createProfessional,
  type Professional,
} from '#modules/identity/domain/professional/professional.js';

export interface ProfessionalRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
}

export function toProfessional(row: ProfessionalRow): Professional {
  return createProfessional({
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
  });
}
