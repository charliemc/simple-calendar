import { describe, expect, it } from 'vitest';

import { countCodePoints } from './strings.js';

describe('countCodePoints', () => {
  it('counts plain characters', () => {
    expect(countCodePoints('Ada')).toBe(3);
  });

  it('counts an emoji outside the BMP as one, unlike String#length', () => {
    expect(countCodePoints('😀')).toBe(1);
  });
});
