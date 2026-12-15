import { Router } from 'express';
import { StatusCodes } from 'http-status-codes';

import type { Database } from '#shared/infrastructure/database/database.js';

export interface HealthRouterDeps {
  database: Database;
}

export function healthRouterBuilder({ database }: HealthRouterDeps): Router {
  const router = Router();

  router.get('/health', async (_request, response) => {
    try {
      await database.query('SELECT 1');
      response.status(StatusCodes.OK).json({ status: 'ok', database: 'up' });
    } catch (error) {
      // Refused connections surface as an AggregateError with an empty message but a code.
      const { message, code } = error as NodeJS.ErrnoException;
      console.error(`Health check failed: ${message || code}`);
      response.status(StatusCodes.SERVICE_UNAVAILABLE).json({ status: 'error', database: 'down' });
    }
  });

  return router;
}
