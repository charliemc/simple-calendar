import { createId } from './id.js';
import type { IdGenerator } from './id-generator.js';

export function idGeneratorContract(makeIdGenerator: () => IdGenerator): void {
  it('returns a valid UUID', () => {
    const id = makeIdGenerator().generate();

    expect(() => createId(id)).not.toThrow();
  });
}
