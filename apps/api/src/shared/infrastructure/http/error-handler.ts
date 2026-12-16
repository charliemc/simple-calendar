import type { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';

import {
  badRequest,
  type HttpError,
  isClientError,
  isHttpError,
  isInvalidJson,
} from './http-error.js';

export const INVALID_JSON_MESSAGE = 'Invalid JSON payload';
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
  sendHttpError(response, {
    status: StatusCodes.INTERNAL_SERVER_ERROR,
    message: INTERNAL_SERVER_ERROR_MESSAGE,
  });
}

function sendHttpError(response: Response, httpError: HttpError): void {
  response.status(httpError.status).json({ error: httpError });
}
