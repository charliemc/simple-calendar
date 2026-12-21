import type { IdGenerator } from '#modules/shared/domain/id-generator.js';

export function fixedIdGenerator(id: string): IdGenerator {
  return {
    generate() {
      return id;
    },
  };
}
