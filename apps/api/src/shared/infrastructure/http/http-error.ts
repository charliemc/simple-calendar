import { StatusCodes } from 'http-status-codes';

import { isNil } from '#shared/utils/type-checkers.js';

export interface HttpError {
  status: number;
  message: string;
}

export function isHttpError(error: Error | HttpError): error is HttpError {
  return !(error instanceof Error) && !isNil(error.status) && !isNil(error.message);
}

/** For a status decided outside our code, such as a library's error; otherwise use a named factory. */
export function httpError(status: number, message: string): HttpError {
  return { status, message };
}

export function badRequest(message: string): HttpError {
  return { status: StatusCodes.BAD_REQUEST, message };
}

export function notFound(message: string): HttpError {
  return { status: StatusCodes.NOT_FOUND, message };
}

export function internalServerError(): HttpError {
  return { status: StatusCodes.INTERNAL_SERVER_ERROR, message: 'Something went wrong' };
}
