import { InvalidValueError } from '#modules/shared/domain/errors/invalid-value-error.js';

import { createProfessionalName } from './professional-name.js';

describe('createProfessionalName', () => {
  it('trims the input', () => {
    expect(createProfessionalName('  Ada Lovelace ')).toBe('Ada Lovelace');
  });

  it.each(['', '   '])('rejects %j', (raw) => {
    expect(() => createProfessionalName(raw)).toThrow(InvalidValueError);
  });

  it('accepts a name of 100 characters', () => {
    expect(() => createProfessionalName('a'.repeat(100))).not.toThrow();
  });

  it('rejects a name of 101 characters', () => {
    expect(() => createProfessionalName('a'.repeat(101))).toThrow(InvalidValueError);
  });

  it('counts characters, not UTF-16 units', () => {
    expect(() => createProfessionalName('😀'.repeat(100))).not.toThrow();
  });

  it('states the rule in the error message, without the rejected input', () => {
    expect(() => createProfessionalName('leaked-value'.repeat(10))).toThrow(
      new InvalidValueError('Professional name must have between 1 and 100 characters'),
    );
  });
});
