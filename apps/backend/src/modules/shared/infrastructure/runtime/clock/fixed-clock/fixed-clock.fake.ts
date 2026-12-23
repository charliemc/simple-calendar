import type { Clock } from '#modules/shared/domain/ports/clock.js';

export function fixedClock(date: Date): Clock {
  return {
    now() {
      return date;
    },
  };
}
