import { idGeneratorContract } from '#shared/domain/id-generator.contract.js';

import { randomUuidIdGenerator } from './random-uuid-id-generator.js';

describe('randomUuidIdGenerator', () => {
  idGeneratorContract(() => randomUuidIdGenerator);
});
