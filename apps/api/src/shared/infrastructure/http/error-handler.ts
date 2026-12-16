import type { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';

import { type HttpError, httpError, isHttpError } from './http-error.js';

export const INTERNAL_SERVER_ERROR_MESSAGE = 'Something went wrong';

export function errorHandler(
  error: Error | HttpError,
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (isHttpError(error)) {
    response.status(error.status).json({ error });
    return;
  }

  console.error(error.stack ?? error.message);
  response.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
    error: httpError(StatusCodes.INTERNAL_SERVER_ERROR, INTERNAL_SERVER_ERROR_MESSAGE),
  });
}
