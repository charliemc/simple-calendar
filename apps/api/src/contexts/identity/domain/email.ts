import { InvalidEmailError } from './errors/invalid-email-error.js';

const MAX_EMAIL_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export type Email = string & { readonly __brand: 'Email' };

export function createEmail(raw: string): Email {
  const normalized = raw.trim().toLowerCase();

  if (normalized.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(normalized)) {
    throw new InvalidEmailError(MAX_EMAIL_LENGTH);
  }

  return normalized as Email;
}
