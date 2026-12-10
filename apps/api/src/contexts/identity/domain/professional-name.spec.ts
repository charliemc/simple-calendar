import { describe, expect, it } from 'vitest';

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
});
