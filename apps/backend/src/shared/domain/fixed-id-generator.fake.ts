import type { IdGenerator } from './id-generator.js';

export function fixedIdGenerator(id: string): IdGenerator {
  return {
    generate() {
      return id;
    },
  };
}
