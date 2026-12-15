import { InvalidPasswordError } from './errors/invalid-password-error.js';
import { createPassword } from './password.js';

describe('createPassword', () => {
  it('rejects a password of 14 characters', () => {
    expect(() => createPassword('a'.repeat(14))).toThrow(InvalidPasswordError);
  });

  it('accepts a password of 15 characters', () => {
    expect(createPassword('a'.repeat(15))).toBe('a'.repeat(15));
  });
});
