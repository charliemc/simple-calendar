import { InvalidValueError } from '#shared/domain/errors/invalid-value-error.js';

import { InvalidProfessionalNameError } from './errors/invalid-professional-name-error.js';
import { createProfessionalName } from './professional-name.js';

describe('createProfessionalName', () => {
  it('trims the input', () => {
    expect(createProfessionalName('  Ada Lovelace ')).toBe('Ada Lovelace');
  });

  it.each(['', '   '])('rejects %j', (raw) => {
    expect(() => createProfessionalName(raw)).toThrow(InvalidProfessionalNameError);
  });

  it('accepts a name of 100 characters', () => {
    expect(() => createProfessionalName('a'.repeat(100))).not.toThrow();
  });

  it('rejects a name of 101 characters', () => {
    expect(() => createProfessionalName('a'.repeat(101))).toThrow(InvalidProfessionalNameError);
  });

  it('counts characters, not UTF-16 units', () => {
    expect(() => createProfessionalName('😀'.repeat(100))).not.toThrow();
  });

  it('throws an InvalidValueError stating the rule, without the rejected input', () => {
    const rejected = 'leaked-value'.repeat(10);

    function act() {
      return createProfessionalName(rejected);
    }

    expect(act).toThrow(InvalidValueError);
    expect(act).toThrow(InvalidProfessionalNameError);
    expect(act).toThrow(
      expect.objectContaining({
        message: 'Professional name must have between 1 and 100 characters',
      }),
    );
    expect(act).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('leaked-value') }),
    );
  });
});
