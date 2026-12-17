import { randomUUID } from 'node:crypto';

import type { IdGenerator } from '#shared/domain/id-generator.js';

export const randomUuidIdGenerator: IdGenerator = {
  generate() {
    return randomUUID();
  },
};
