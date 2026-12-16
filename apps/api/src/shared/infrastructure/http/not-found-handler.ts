import type { NextFunction, Request, Response } from 'express';

import { notFound } from './http-error.js';

export const ROUTE_NOT_FOUND_MESSAGE = 'Route not found';

export function notFoundHandler(_request: Request, _response: Response, next: NextFunction): void {
  next(notFound(ROUTE_NOT_FOUND_MESSAGE));
}
