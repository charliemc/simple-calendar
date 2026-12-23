import { clockContract } from '#modules/shared/domain/ports/clock.contract.js';

import { fixedClock } from './fixed-clock.fake.js';

describe('fixed Clock', () => {
  clockContract(() => fixedClock(new Date('2026-01-15T10:00:00.000Z')));
});
