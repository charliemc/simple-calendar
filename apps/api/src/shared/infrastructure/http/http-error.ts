import { getReasonPhrase, StatusCodes } from 'http-status-codes';

import { isNil } from '#shared/utils/type-checkers.js';

export interface HttpError {
  status: number;
  message: string;
}

export interface BodyParserError extends Error {
  status?: number;
  type?: string;
}

export function isHttpError(error: Error | HttpError): error is HttpError {
  return !(error instanceof Error) && !isNil(error.status) && !isNil(error.message);
}

export function badRequest(message: string): HttpError {
  return { status: StatusCodes.BAD_REQUEST, message };
}

export function notFound(message: string): HttpError {
  return { status: StatusCodes.NOT_FOUND, message };
}

export function isInvalidJson(error: BodyParserError): boolean {
  return error.type === 'entity.parse.failed';
}

export function isClientError(
  error: BodyParserError,
): error is BodyParserError & { status: number } {
  return (
    !isNil(error.status) &&
    error.status >= StatusCodes.BAD_REQUEST &&
    error.status < StatusCodes.INTERNAL_SERVER_ERROR
  );
}

export function statusText(status: number): string {
  try {
    return getReasonPhrase(status);
  } catch {
    return '';
  }
}
