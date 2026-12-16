import type { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';

import { isNil } from '#shared/utils/type-checkers.js';

import { badRequest, httpError } from './http-error.js';

export const INVALID_JSON_MESSAGE = 'Invalid JSON payload';

export interface BodyParserError extends Error {
  status?: number;
  type?: string;
}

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

function isInvalidJson(error: BodyParserError): boolean {
  return error.type === 'entity.parse.failed';
}

function isClientError(error: BodyParserError): error is BodyParserError & { status: number } {
  return (
    !isNil(error.status) &&
    error.status >= StatusCodes.BAD_REQUEST &&
    error.status < StatusCodes.INTERNAL_SERVER_ERROR
  );
}
