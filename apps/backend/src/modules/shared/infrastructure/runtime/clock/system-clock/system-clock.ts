import type { Clock } from '#modules/shared/domain/ports/clock.js';

export const systemClock: Clock = {
  now() {
    return new Date();
  },
};
