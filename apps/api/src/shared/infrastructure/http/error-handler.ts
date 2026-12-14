import { STATUS_CODES } from 'node:http';

import type { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';

import { type BodyParserError, isClientError, isInvalidJson } from './http-error.js';

export function errorHandler(
  error: BodyParserError,
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (isInvalidJson(error)) {
    response
      .status(StatusCodes.BAD_REQUEST)
      .json({ error: STATUS_CODES[StatusCodes.BAD_REQUEST], message: 'Invalid JSON payload' });
    return;
  }

  if (isClientError(error)) {
    response.status(error.status).json({ error: STATUS_CODES[error.status] ?? 'Bad Request' });
    return;
  }

  console.error(error.stack ?? error.message);
  response.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ error: 'Internal Server Error' });
}
