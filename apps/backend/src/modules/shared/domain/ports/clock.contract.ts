import type { Clock } from './clock.js';

export function clockContract(makeClock: () => Clock): void {
  it('returns a valid date', () => {
    expect(Number.isFinite(makeClock().now().getTime())).toBe(true);
  });
}
