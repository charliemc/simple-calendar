import { idGeneratorContract } from '#modules/shared/domain/ports/id-generator.contract.js';

import { fixedIdGenerator } from './fixed-id-generator.fake.js';

describe('fixed IdGenerator', () => {
  idGeneratorContract(() => fixedIdGenerator('0f8fad5b-d9cb-469f-a165-70867728950e'));
});
