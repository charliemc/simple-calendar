import { InvalidIdError } from './errors/invalid-id-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Id<Entity extends string> = string & { readonly __entity: Entity };

export function createId<Entity extends string>(raw: string): Id<Entity> {
  if (!UUID_PATTERN.test(raw)) {
    throw new InvalidIdError();
  }

  return raw.toLowerCase() as Id<Entity>;
}
