import { countCodePoints } from '#shared/utils/strings.js';

import { InvalidPasswordError } from './errors/invalid-password-error.js';

export const MIN_PASSWORD_LENGTH = 15;

export type Password = string & { readonly __brand: 'Password' };

export function createPassword(raw: string): Password {
  if (countCodePoints(raw) < MIN_PASSWORD_LENGTH) {
    throw new InvalidPasswordError();
  }

  return raw as Password;
}
