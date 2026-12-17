import { isEmpty } from './array.js';

describe('isEmpty', () => {
  it('is true for an array with no items', () => {
    expect(isEmpty([])).toBe(true);
  });

  it('is false for an array with items', () => {
    expect(isEmpty([0])).toBe(false);
  });
});
