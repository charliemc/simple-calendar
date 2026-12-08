import { randomUUID } from 'node:crypto';

import type { IdGenerator } from '../../domain/id-generator.js';

export const randomUuidGenerator: IdGenerator = {
  generate: () => randomUUID(),
};
