import { describe, expect, it } from 'vitest';

import { InvalidProfessionalIdError } from './errors/invalid-professional-id-error.js';
import { createProfessionalId } from './professional-id.js';

describe('createProfessionalId', () => {
  it('accepts a valid UUID', () => {
    expect(createProfessionalId('0f8fad5b-d9cb-469f-a165-70867728950e')).toBe(
      '0f8fad5b-d9cb-469f-a165-70867728950e',
    );
  });

  it('normalizes an uppercase UUID to lowercase', () => {
    expect(createProfessionalId('0F8FAD5B-D9CB-469F-A165-70867728950E')).toBe(
      '0f8fad5b-d9cb-469f-a165-70867728950e',
    );
  });

  it.each([
    '',
    'not-a-uuid',
    '0f8fad5b-d9cb-469f-a165-70867728950',
    ' 0f8fad5b-d9cb-469f-a165-70867728950e',
  ])('rejects %j', (raw) => {
    expect(() => createProfessionalId(raw)).toThrow(InvalidProfessionalIdError);
  });

  it('does not echo the rejected input', () => {
    expect(() => createProfessionalId('secret-value')).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('secret-value') }),
    );
  });
});
