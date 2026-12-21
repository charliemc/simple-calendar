import type { NextFunction, Request, Response } from 'express';

import { type HttpError, internalServerError, isHttpError } from '#shared/http/http-error.js';

export function serverErrorHandler(
  error: Error | HttpError,
  _request: Request,
  _response: Response,
  next: NextFunction,
): void {
  next(isHttpError(error) ? error : internalServerError());
}
