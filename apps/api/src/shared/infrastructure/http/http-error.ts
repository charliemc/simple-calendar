import { getReasonPhrase, StatusCodes } from 'http-status-codes';

import { isNil } from '#shared/utils/type-checkers.js';

export interface BodyParserError extends Error {
  status?: number;
  type?: string;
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
