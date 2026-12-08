import { InvalidEmailError } from './errors.js';

// RFC 5321 limit for a forward path.
const MAX_EMAIL_LENGTH = 254;
// Pragmatic syntax check: one "@", no whitespace, and a dotted domain without empty labels.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export type Email = string & { readonly __brand: 'Email' };

export function createEmail(raw: string): Email {
  const normalized = raw.trim().toLowerCase();

  if (normalized.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(normalized)) {
    throw new InvalidEmailError();
  }

  return normalized as Email;
}
