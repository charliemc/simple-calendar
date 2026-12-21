import { idGeneratorContract } from '#modules/shared/domain/ports/id-generator.contract.js';

import { randomUuidIdGenerator } from './random-uuid-id-generator.js';

describe('randomUuidIdGenerator', () => {
  idGeneratorContract(() => randomUuidIdGenerator);

  it('returns distinct ids', () => {
    expect(randomUuidIdGenerator.generate()).not.toBe(randomUuidIdGenerator.generate());
  });
});
