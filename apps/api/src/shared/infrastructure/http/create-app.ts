import { STATUS_CODES } from 'node:http';

import express, { type ErrorRequestHandler, type Express } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { Pool } from 'pg';

import { isNil } from '#shared/utils/type-checkers.js';

import { createHealthRouter } from './health-router.js';

interface HttpError extends Error {
  status?: number;
  type?: string;
}

export const errorHandler: ErrorRequestHandler = (error: HttpError, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error.type === 'entity.parse.failed') {
    response.status(StatusCodes.BAD_REQUEST).json({ error: 'Invalid JSON payload' });
    return;
  }

  // Other body parser failures (payload too large, unsupported charset...) are client errors too.
  if (
    !isNil(error.status) &&
    error.status >= StatusCodes.BAD_REQUEST &&
    error.status < StatusCodes.INTERNAL_SERVER_ERROR
  ) {
    response.status(error.status).json({ error: STATUS_CODES[error.status] ?? 'Bad Request' });
    return;
  }

  // Log the stack only: extra error properties may carry request data or credentials.
  console.error(error.stack ?? error.message);
  response.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ error: 'Internal Server Error' });
};

export function createApp({ pool }: { pool: Pool }): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());
  app.use(createHealthRouter(pool));
  app.use((_request, response) => {
    response.status(StatusCodes.NOT_FOUND).json({ error: 'Not Found' });
  });
  app.use(errorHandler);

  return app;
}
