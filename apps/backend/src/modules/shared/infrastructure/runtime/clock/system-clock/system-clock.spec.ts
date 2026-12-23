import { clockContract } from '#modules/shared/domain/ports/clock.contract.js';

import { systemClock } from './system-clock.js';

describe('systemClock', () => {
  clockContract(() => systemClock);

  it('returns the current time', () => {
    const before = Date.now();
    const now = systemClock.now().getTime();

    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });
});
