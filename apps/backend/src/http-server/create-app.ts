import express, { type Express, type Router } from 'express';

import type { Database } from '#shared/database/database.js';

import { healthRouterBuilder } from './health/health-router.js';
import { bodyParserErrorHandler } from './middlewares/body-parser-error-handler.js';
import { errorHandler } from './middlewares/error-handler.js';
import { errorLogger } from './middlewares/error-logger.js';
import { notFoundHandler } from './middlewares/not-found-handler.js';
import { serverErrorHandler } from './middlewares/server-error-handler.js';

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
  app.use(bodyParserErrorHandler);
  app.use(healthRouterBuilder({ database }));
  routers.forEach((router) => app.use(router));
  app.use(notFoundHandler);
  app.use(errorLogger);
  app.use(serverErrorHandler);
  app.use(errorHandler);

  return app;
}
