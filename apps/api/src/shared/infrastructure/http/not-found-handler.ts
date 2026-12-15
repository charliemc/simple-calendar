import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';

import { statusText } from './http-error.js';

export function notFoundHandler(_request: Request, response: Response): void {
  response.status(StatusCodes.NOT_FOUND).json({ error: statusText(StatusCodes.NOT_FOUND) });
}
