import { describe, expect, it } from 'vitest';

import { InvalidIdError } from './errors/invalid-id-error.js';
import { createId, type Id } from './id.js';

const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('createId', () => {
  it('accepts a valid UUID', () => {
    expect(createId(UUID)).toBe(UUID);
  });

  it('normalizes an uppercase UUID to lowercase', () => {
    expect(createId(UUID.toUpperCase())).toBe(UUID);
  });

  it.each(['', 'not-a-uuid', UUID.slice(0, -1), ` ${UUID}`])('rejects %j', (raw) => {
    expect(() => createId(raw)).toThrow(InvalidIdError);
  });

  it('does not echo the rejected input', () => {
    expect(() => createId('secret-value')).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('secret-value') }),
    );
  });

  it('keeps ids of different entities apart at compile time', () => {
    const professionalId: Id<'Professional'> = createId(UUID);

    // @ts-expect-error an Id<'Professional'> is not an Id<'Appointment'>
    const appointmentId: Id<'Appointment'> = professionalId;

    expect(appointmentId).toBe(professionalId);
  });
});
