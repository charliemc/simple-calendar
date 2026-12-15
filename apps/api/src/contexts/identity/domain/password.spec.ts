import { InvalidPasswordError } from './errors/invalid-password-error.js';
import { createPassword } from './password.js';

describe('createPassword', () => {
  it('rejects a password of 14 characters', () => {
    expect(() => createPassword('a'.repeat(14))).toThrow(InvalidPasswordError);
  });

  it('accepts a password of 15 characters', () => {
    expect(createPassword('a'.repeat(15))).toBe('a'.repeat(15));
  });

  it('accepts a password of 128 characters', () => {
    expect(createPassword('a'.repeat(128))).toBe('a'.repeat(128));
  });

  it('rejects a password of 129 characters', () => {
    expect(() => createPassword('a'.repeat(129))).toThrow(InvalidPasswordError);
  });

  it.each(['contraseña-larga-1', 'contrasé-larga-12', 'contrasena-😀-123'])('rejects %j', (raw) => {
    expect(() => createPassword(raw)).toThrow(InvalidPasswordError);
  });
});
