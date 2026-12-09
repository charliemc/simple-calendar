import { describe, expect, it } from 'vitest';

import { createProfessionalId } from '#shared/domain/professional-id.js';

import { randomUuidGenerator } from './random-uuid-generator.js';

describe('randomUuidGenerator', () => {
  it('generates ids accepted by createProfessionalId', () => {
    const id = randomUuidGenerator.generate();

    expect(createProfessionalId(id)).toBe(id);
  });

  it('generates a different id on each call', () => {
    expect(randomUuidGenerator.generate()).not.toBe(randomUuidGenerator.generate());
  });
});
