import { countCodePoints } from '#shared/utils/strings.js';

import { InvalidPasswordError } from './errors/invalid-password-error.js';

export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 128;
const PRINTABLE_ASCII = /^[\x20-\x7E]*$/;

export type Password = string & { readonly __brand: 'Password' };

export function createPassword(raw: string): Password {
  const length = countCodePoints(raw);

  if (length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH || !PRINTABLE_ASCII.test(raw)) {
    throw new InvalidPasswordError(MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH);
  }

  return raw as Password;
}
