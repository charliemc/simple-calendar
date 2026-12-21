import type { NextFunction, Request, Response } from 'express';

import type { HttpError } from '#shared/http/http-error.js';

export function errorHandler(
  error: HttpError,
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (response.headersSent) {
    next(error);
    return;
  }

  response.status(error.status).json({ error });
}
