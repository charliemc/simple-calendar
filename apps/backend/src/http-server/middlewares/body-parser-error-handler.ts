import type { NextFunction, Request, Response } from 'express';

import { badRequest, httpError } from '#shared/http/http-error.js';

import { isBodyParserError, isClientError, isInvalidJson } from './body-parser-error.js';

export function bodyParserErrorHandler(
  error: Error,
  _request: Request,
  _response: Response,
  next: NextFunction,
): void {
  if (!isBodyParserError(error)) {
    next(error);
  } else if (isInvalidJson(error)) {
    next(badRequest('Invalid JSON payload'));
  } else if (isClientError(error)) {
    next(httpError(error.status, error.message));
  } else {
    next(error);
  }
}
