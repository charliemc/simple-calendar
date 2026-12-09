import { describe, expect, it } from 'vitest';

import { InvalidProfessionalIdError } from '../../../shared/domain/errors/invalid-professional-id-error.js';
import { InvalidEmailError } from './errors/invalid-email-error.js';
import { changePassword, createProfessional } from './professional.js';

const RAW_ID = '0F8FAD5B-D9CB-469F-A165-70867728950E';

describe('createProfessional', () => {
  it('builds a professional from raw values, normalizing its value objects', () => {
    expect(
      createProfessional({ id: RAW_ID, email: ' Owner@Example.com ', passwordHash: 'hash-1' }),
    ).toEqual({
      id: '0f8fad5b-d9cb-469f-a165-70867728950e',
      email: 'owner@example.com',
      passwordHash: 'hash-1',
    });
  });

  it('rejects an invalid id', () => {
    expect(() =>
      createProfessional({ id: 'not-a-uuid', email: 'owner@example.com', passwordHash: 'hash-1' }),
    ).toThrow(InvalidProfessionalIdError);
  });

  it('rejects an invalid email', () => {
    expect(() =>
      createProfessional({ id: RAW_ID, email: 'not-an-email', passwordHash: 'hash-1' }),
    ).toThrow(InvalidEmailError);
  });
});

describe('changePassword', () => {
  it('returns a new professional with the new hash and leaves the original unchanged', () => {
    const original = createProfessional({
      id: RAW_ID,
      email: 'owner@example.com',
      passwordHash: 'hash-1',
    });

    const updated = changePassword(original, 'hash-2');

    expect(updated).toEqual({ ...original, passwordHash: 'hash-2' });
    expect(updated).not.toBe(original);
    expect(original.passwordHash).toBe('hash-1');
  });
});
