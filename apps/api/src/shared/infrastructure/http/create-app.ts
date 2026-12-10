import { STATUS_CODES } from 'node:http';

import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { StatusCodes } from 'http-status-codes';

import type { Database } from '#shared/infrastructure/database/database.js';

import { createHealthRouter } from './health-router.js';
import { type HttpError, isClientError, isInvalidJson } from './http-error.js';

export function errorHandler(
  error: HttpError,
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (isInvalidJson(error)) {
    response.status(StatusCodes.BAD_REQUEST).json({ error: 'Invalid JSON payload' });
    return;
  }

  // Other body parser failures (payload too large, unsupported charset...) are client errors too.
  if (isClientError(error)) {
    response.status(error.status).json({ error: STATUS_CODES[error.status] ?? 'Bad Request' });
    return;
  }

  // Log the stack only: extra error properties may carry request data or credentials.
  console.error(error.stack ?? error.message);
  response.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ error: 'Internal Server Error' });
}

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
