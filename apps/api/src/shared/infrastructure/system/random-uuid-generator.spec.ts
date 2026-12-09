import { describe, expect, it } from 'vitest';

import { createUuid } from '#shared/domain/uuid.js';

import { randomUuidGenerator } from './random-uuid-generator.js';

describe('randomUuidGenerator', () => {
  it('generates valid UUIDs', () => {
    const id = randomUuidGenerator.generate();

    expect(createUuid(id)).toBe(id);
  });

  it('generates a different id on each call', () => {
    expect(randomUuidGenerator.generate()).not.toBe(randomUuidGenerator.generate());
  });
});
