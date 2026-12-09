import { describe, expect, it } from 'vitest';

import { InvalidUuidError } from './errors/invalid-uuid-error.js';
import { createId, createUuid, type Id } from './uuid.js';

const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('createUuid', () => {
  it('accepts a valid UUID', () => {
    expect(createUuid(UUID)).toBe(UUID);
  });

  it('normalizes an uppercase UUID to lowercase', () => {
    expect(createUuid(UUID.toUpperCase())).toBe(UUID);
  });

  it.each(['', 'not-a-uuid', UUID.slice(0, -1), ` ${UUID}`])('rejects %j', (raw) => {
    expect(() => createUuid(raw)).toThrow(InvalidUuidError);
  });

  it('does not echo the rejected input', () => {
    expect(() => createUuid('secret-value')).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('secret-value') }),
    );
  });
});

describe('createId', () => {
  it('validates and normalizes like createUuid', () => {
    expect(createId<'Professional'>(UUID.toUpperCase())).toBe(UUID);
  });

  it('rejects a non-UUID', () => {
    expect(() => createId<'Professional'>('not-a-uuid')).toThrow(InvalidUuidError);
  });

  it('keeps ids of different entities apart at compile time', () => {
    const professionalId = createId<'Professional'>(UUID);

    // @ts-expect-error an Id<'Professional'> is not an Id<'Appointment'>
    const appointmentId: Id<'Appointment'> = professionalId;

    expect(appointmentId).toBe(professionalId);
  });
});
