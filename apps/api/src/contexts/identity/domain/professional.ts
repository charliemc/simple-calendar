import { createId } from '#shared/domain/id.js';
import type { ProfessionalId } from '#shared/domain/professional-id.js';
import { validateFields } from '#shared/domain/validate-fields.js';

import { createEmail, type Email } from './email.js';
import { createProfessionalName, type ProfessionalName } from './professional-name.js';

export interface Professional {
  readonly id: ProfessionalId;
  readonly email: Email;
  readonly name: ProfessionalName;
  readonly passwordHash: string;
}

export interface CreateProfessionalProps {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
}

export function createProfessional({
  id,
  email,
  name,
  passwordHash,
}: CreateProfessionalProps): Professional {
  const fields = validateFields({
    email: () => createEmail(email),
    name: () => createProfessionalName(name),
  });

  return { id: createId(id), ...fields, passwordHash };
}
