import type { Clock } from '#shared/domain/clock.js';

export const systemClock: Clock = {
  now: () => new Date(),
};
