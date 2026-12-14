import express, { type Express, type Router } from 'express';
import { StatusCodes } from 'http-status-codes';

import type { Database } from '#shared/infrastructure/database/database.js';

import { errorHandler } from './error-handler.js';
import { healthRouterBuilder } from './health-router.js';

export function createApp({
  database,
  routers,
}: {
  database: Database;
  routers: Router[];
}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());
  app.use(healthRouterBuilder({ database }));
  routers.forEach((router) => app.use(router));
  app.use((_request, response) => {
    response.status(StatusCodes.NOT_FOUND).json({ error: 'Not Found' });
  });
  app.use(errorHandler);

  return app;
}
