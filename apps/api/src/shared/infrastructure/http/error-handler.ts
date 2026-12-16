import type { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';

import {
  type HttpError,
  isClientError,
  isHttpError,
  isInvalidJson,
  statusText,
} from './http-error.js';

export const INVALID_JSON_MESSAGE = 'Invalid JSON payload';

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

  if (isInvalidJson(error)) {
    response
      .status(StatusCodes.BAD_REQUEST)
      .json({ error: statusText(StatusCodes.BAD_REQUEST), message: INVALID_JSON_MESSAGE });
    return;
  }

  if (isClientError(error)) {
    response.status(error.status).json({ error: statusText(error.status) });
    return;
  }

  console.error(error.stack ?? error.message);
  response
    .status(StatusCodes.INTERNAL_SERVER_ERROR)
    .json({ error: statusText(StatusCodes.INTERNAL_SERVER_ERROR) });
}
