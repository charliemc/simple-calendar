import { describe, expect, it } from 'vitest';

import { createProfessionalId } from '../../../shared/domain/professional-id.js';
import { createEmail } from './email.js';
import { changePassword, createProfessional } from './professional.js';

const id = createProfessionalId('0f8fad5b-d9cb-469f-a165-70867728950e');
const email = createEmail('owner@example.com');

describe('createProfessional', () => {
  it('builds a professional from its id, email and password hash', () => {
    expect(createProfessional({ id, email, passwordHash: 'hash-1' })).toEqual({
      id,
      email,
      passwordHash: 'hash-1',
    });
  });
});

describe('changePassword', () => {
  it('returns a new professional with the new hash and leaves the original unchanged', () => {
    const original = createProfessional({ id, email, passwordHash: 'hash-1' });

    const updated = changePassword(original, 'hash-2');

    expect(updated).toEqual({ id, email, passwordHash: 'hash-2' });
    expect(updated).not.toBe(original);
    expect(original.passwordHash).toBe('hash-1');
  });
});
