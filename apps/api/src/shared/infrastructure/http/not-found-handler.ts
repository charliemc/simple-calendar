import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';

export function notFoundHandler(_request: Request, response: Response): void {
  response.status(StatusCodes.NOT_FOUND).json({ error: 'Not Found' });
}
