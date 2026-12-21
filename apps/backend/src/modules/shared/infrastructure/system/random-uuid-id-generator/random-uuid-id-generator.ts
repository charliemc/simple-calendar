import { randomUUID } from 'node:crypto';

import type { IdGenerator } from '#modules/shared/domain/id-generator.js';

export const randomUuidIdGenerator: IdGenerator = {
  generate() {
    return randomUUID();
  },
};
