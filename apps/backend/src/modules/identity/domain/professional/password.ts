import { InvalidValueError } from '#modules/shared/domain/errors/invalid-value-error.js';
import { countCodePoints } from '#shared/utils/string.js';

export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 128;
const PRINTABLE_ASCII = /^[\x20-\x7E]*$/;

export type Password = string & { readonly __brand: 'Password' };

export function createPassword(raw: string): Password {
  const length = countCodePoints(raw);

  if (length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH || !PRINTABLE_ASCII.test(raw)) {
    throw new InvalidValueError(
      `Password must have between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} printable ASCII characters`,
    );
  }

  return raw as Password;
}
