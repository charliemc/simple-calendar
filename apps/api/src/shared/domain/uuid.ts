import { InvalidUuidError } from './errors/invalid-uuid-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Uuid = string & { readonly __brand: 'Uuid' };

export type Id<Entity extends string> = Uuid & { readonly __entity: Entity };

export function createUuid(raw: string): Uuid {
  if (!UUID_PATTERN.test(raw)) {
    throw new InvalidUuidError();
  }

  return raw.toLowerCase() as Uuid;
}

export function createId<Entity extends string>(raw: string): Id<Entity> {
  return createUuid(raw) as Id<Entity>;
}
