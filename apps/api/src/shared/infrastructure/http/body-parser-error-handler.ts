import type { NextFunction, Request, Response } from 'express';

import { type BodyParserError, isClientError, isInvalidJson } from './body-parser-error.js';
import { badRequest, httpError } from './http-error.js';

export const INVALID_JSON_MESSAGE = 'Invalid JSON payload';

export function bodyParserErrorHandler(
  error: BodyParserError,
  _request: Request,
  _response: Response,
  next: NextFunction,
): void {
  if (isInvalidJson(error)) {
    next(badRequest(INVALID_JSON_MESSAGE));
  } else if (isClientError(error)) {
    next(httpError(error.status, error.message));
  } else {
    next(error);
  }
}
