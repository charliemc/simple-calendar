import express, { type Express, type Router } from 'express';

import type { Database } from '#shared/infrastructure/database/database.js';

import { bodyParserErrorHandler } from './body-parser-error-handler.js';
import { errorHandler } from './error-handler.js';
import { errorLogger } from './error-logger.js';
import { healthRouterBuilder } from './health-router.js';
import { notFoundHandler } from './not-found-handler.js';
import { serverErrorHandler } from './server-error-handler.js';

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
