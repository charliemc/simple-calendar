import type { NextFunction, Request, Response } from 'express';

import { type HttpError, isHttpError } from '#shared/http/http-error.js';

export function errorLogger(
  error: Error | HttpError,
  _request: Request,
  _response: Response,
  next: NextFunction,
): void {
  if (!isHttpError(error)) {
    console.error(error.stack ?? error.message);
  }
  next(error);
}
