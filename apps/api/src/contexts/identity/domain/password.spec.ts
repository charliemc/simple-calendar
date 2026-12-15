import { InvalidValueError } from '#shared/domain/errors/invalid-value-error.js';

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

  it('keeps spaces and symbols, untrimmed', () => {
    expect(createPassword('  correct horse !@#$%^&*()~  ')).toBe('  correct horse !@#$%^&*()~  ');
  });

  it.each(['contraseña-larga-1', 'contrasé-larga-12', 'contrasena-😀-123'])('rejects %j', (raw) => {
    expect(() => createPassword(raw)).toThrow(InvalidPasswordError);
  });

  it('throws an InvalidValueError stating the rule, without the rejected input', () => {
    function act() {
      return createPassword('leaked-value');
    }

    expect(act).toThrow(InvalidValueError);
    expect(act).toThrow(InvalidPasswordError);
    expect(act).toThrow(
      expect.objectContaining({
        message: 'Password must have between 15 and 128 printable ASCII characters',
      }),
    );
    expect(act).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('leaked-value') }),
    );
  });
});
