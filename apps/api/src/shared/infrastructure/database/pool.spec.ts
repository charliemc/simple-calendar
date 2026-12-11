import { describe, expect, it } from 'vitest';

import { createPool } from './pool.js';

describe('createPool', () => {
  it('handles idle client errors so they do not crash the process', async () => {
    const pool = createPool('postgresql://postgres:postgres@localhost:5432/simple_calendar_test');

    expect(pool.listenerCount('error')).toBeGreaterThan(0);
    await pool.end();
  });
});
