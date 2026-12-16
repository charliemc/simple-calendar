import type { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';

import {
  badRequest,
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
    sendHttpError(response, error);
    return;
  }

  if (isInvalidJson(error)) {
    sendHttpError(response, badRequest(INVALID_JSON_MESSAGE));
    return;
  }

  if (isClientError(error)) {
    sendHttpError(response, { status: error.status, message: error.message });
    return;
  }

  console.error(error.stack ?? error.message);
  response
    .status(StatusCodes.INTERNAL_SERVER_ERROR)
    .json({ error: statusText(StatusCodes.INTERNAL_SERVER_ERROR) });
}

function sendHttpError(response: Response, httpError: HttpError): void {
  response.status(httpError.status).json({ error: httpError });
}
