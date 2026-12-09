import { describe, expect, it } from 'vitest';

import { createId } from '#shared/domain/id.js';

import { randomUuidGenerator } from './random-uuid-generator.js';

describe('randomUuidGenerator', () => {
  it('generates ids accepted by createId', () => {
    const id = randomUuidGenerator.generate();

    expect(createId(id)).toBe(id);
  });

  it('generates a different id on each call', () => {
    expect(randomUuidGenerator.generate()).not.toBe(randomUuidGenerator.generate());
  });
});
