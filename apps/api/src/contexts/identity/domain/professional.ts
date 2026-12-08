import type { ProfessionalId } from '../../../shared/domain/professional-id.js';
import type { Email } from './email.js';

/** A professional as seen by `identity`: credentials and ownership only, nothing about scheduling. */
export interface Professional {
  readonly id: ProfessionalId;
  readonly email: Email;
  readonly passwordHash: string;
}

export interface CreateProfessionalProps {
  id: ProfessionalId;
  email: Email;
  passwordHash: string;
}

export function createProfessional({
  id,
  email,
  passwordHash,
}: CreateProfessionalProps): Professional {
  return { id, email, passwordHash };
}

export function changePassword(professional: Professional, passwordHash: string): Professional {
  return { ...professional, passwordHash };
}
