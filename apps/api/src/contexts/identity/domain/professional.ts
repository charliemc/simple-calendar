import type { ProfessionalId } from '#shared/domain/professional-id.js';
import { createId } from '#shared/domain/uuid.js';

import { createEmail, type Email } from './email.js';

export interface Professional {
  readonly id: ProfessionalId;
  readonly email: Email;
  readonly passwordHash: string;
}

export interface CreateProfessionalProps {
  id: string;
  email: string;
  passwordHash: string;
}

export function createProfessional({
  id,
  email,
  passwordHash,
}: CreateProfessionalProps): Professional {
  return { id: createId<'Professional'>(id), email: createEmail(email), passwordHash };
}

export function changePassword(professional: Professional, passwordHash: string): Professional {
  return { ...professional, passwordHash };
}
