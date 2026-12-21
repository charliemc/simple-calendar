import { createId } from '#modules/shared/domain/id.js';
import type { ProfessionalId } from '#modules/shared/domain/professional-id.js';
import { validateFields } from '#modules/shared/domain/validate-fields.js';

import { createEmail, type Email } from './email.js';
import { createPassword } from './password.js';
import type { PasswordHasher } from './ports/password-hasher.js';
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

export interface CreateProfessionalWithPasswordProps {
  id: string;
  email: string;
  name: string;
  password: string;
}

export async function createProfessionalWithPassword(
  { id, email, name, password }: CreateProfessionalWithPasswordProps,
  passwordHasher: PasswordHasher,
): Promise<Professional> {
  const fields = validateFields({
    email: () => createEmail(email),
    name: () => createProfessionalName(name),
    password: () => createPassword(password),
  });

  return {
    id: createId(id),
    email: fields.email,
    name: fields.name,
    passwordHash: await passwordHasher.hash(fields.password),
  };
}
