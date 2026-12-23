import { InvalidValueError } from '#modules/shared/domain/errors/invalid-value-error.js';

import { createPassword } from './password.js';

describe('createPassword', () => {
  it('rejects a password of 14 characters', () => {
    expect(() => createPassword('a'.repeat(14))).toThrow(InvalidValueError);
  });

  it('accepts a password of 15 characters', () => {
    expect(createPassword('a'.repeat(15))).toBe('a'.repeat(15));
  });

  it('accepts a password of 128 characters', () => {
    expect(createPassword('a'.repeat(128))).toBe('a'.repeat(128));
  });

  it('rejects a password of 129 characters', () => {
    expect(() => createPassword('a'.repeat(129))).toThrow(InvalidValueError);
  });

  it('keeps spaces and symbols, untrimmed', () => {
    expect(createPassword('  correct horse !@#$%^&*()~  ')).toBe('  correct horse !@#$%^&*()~  ');
  });

  it.each(['contraseña-larga-1', 'contrasé-larga-12', 'contrasena-😀-123'])('rejects %j', (raw) => {
    expect(() => createPassword(raw)).toThrow(InvalidValueError);
  });

  it('states the rule in the error message, without the rejected input', () => {
    expect(() => createPassword('leaked-value')).toThrow(
      new InvalidValueError('Password must have between 15 and 128 printable ASCII characters'),
    );
  });
});
