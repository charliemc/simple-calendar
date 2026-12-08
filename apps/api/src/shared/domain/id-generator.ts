/** Generates new ids; callers validate the result with their own `createX` value object factory. */
export interface IdGenerator {
  generate(): string;
}
