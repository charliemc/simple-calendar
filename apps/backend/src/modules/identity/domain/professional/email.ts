import { InvalidValueError } from '#modules/shared/domain/errors/invalid-value-error.js';

const MAX_EMAIL_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@\p{Cc}]+@[^\s@.\p{Cc}]+(\.[^\s@.\p{Cc}]+)+$/u;

export type Email = string & { readonly __brand: 'Email' };

export function createEmail(raw: string): Email {
  const normalized = raw.trim().toLowerCase();

  if (normalized.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(normalized)) {
    throw new InvalidValueError(
      `Email must be a valid address of at most ${MAX_EMAIL_LENGTH} characters`,
    );
  }

  return normalized as Email;
}
