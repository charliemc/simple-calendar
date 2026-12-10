import { describe, expect, it } from 'vitest';

import { isNil } from './type-checkers.js';

describe('isNil', () => {
  it.each([null, undefined])('returns true for %s', (value) => {
    expect(isNil(value)).toBe(true);
  });

  it.each([0, '', false, Number.NaN, [], {}])('returns false for %j', (value) => {
    expect(isNil(value)).toBe(false);
  });
});
