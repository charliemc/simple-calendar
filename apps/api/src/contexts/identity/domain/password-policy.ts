import { PasswordPolicyViolationError } from './errors.js';

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

/** Applies to new passwords only (provisioning), never to login attempts. */
export function assertPasswordPolicy(password: string): void {
  // Spreading a string iterates Unicode code points, so an emoji counts as one character.
  const length = [...password].length;

  if (length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH) {
    throw new PasswordPolicyViolationError(
      `Password must have between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`,
    );
  }
}
