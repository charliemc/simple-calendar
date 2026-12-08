import { Router } from 'express';
import type { Pool } from 'pg';

export function createHealthRouter(pool: Pool): Router {
  const router = Router();

  router.get('/health', async (_request, response) => {
    try {
      await pool.query('SELECT 1');
      response.status(200).json({ status: 'ok', database: 'up' });
    } catch (error) {
      // Refused connections surface as an AggregateError with an empty message but a code.
      const { message, code } = error as NodeJS.ErrnoException;
      console.error(`Health check failed: ${message || code}`);
      response.status(503).json({ status: 'error', database: 'down' });
    }
  });

  return router;
}
