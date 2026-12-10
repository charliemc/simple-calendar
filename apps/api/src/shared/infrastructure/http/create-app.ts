import express, { type Express } from 'express';
import { StatusCodes } from 'http-status-codes';

import type { Database } from '#shared/infrastructure/database/database.js';

import { errorHandler } from './error-handler.js';
import { createHealthRouter } from './health-router.js';

export function createApp({ database }: { database: Database }): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());
  app.use(createHealthRouter(database));
  app.use((_request, response) => {
    response.status(StatusCodes.NOT_FOUND).json({ error: 'Not Found' });
  });
  app.use(errorHandler);

  return app;
}
