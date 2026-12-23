import { StatusCodes } from 'http-status-codes';

import { isNil } from '#shared/utils/type-checkers.js';

export interface HttpErrorDetail {
  field: string;
  message: string;
}

export interface HttpError {
  status: number;
  message: string;
  details?: HttpErrorDetail[];
}

export function isHttpError(error: Error | HttpError): error is HttpError {
  return !(error instanceof Error) && !isNil(error.status) && !isNil(error.message);
}

/** For a status decided outside our code, such as a library's error; otherwise use a named factory. */
export function httpError(status: number, message: string): HttpError {
  return { status, message };
}

export function badRequest(message: string, details?: HttpErrorDetail[]): HttpError {
  return { status: StatusCodes.BAD_REQUEST, message, ...(isNil(details) ? {} : { details }) };
}

export function unauthorized(message: string): HttpError {
  return { status: StatusCodes.UNAUTHORIZED, message };
}

export function notFound(message: string): HttpError {
  return { status: StatusCodes.NOT_FOUND, message };
}

export function conflict(message: string): HttpError {
  return { status: StatusCodes.CONFLICT, message };
}

export function internalServerError(): HttpError {
  return { status: StatusCodes.INTERNAL_SERVER_ERROR, message: 'Something went wrong' };
}
