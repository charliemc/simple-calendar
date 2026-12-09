import { StatusCodes } from 'http-status-codes';

import { isNil } from '#shared/utils/type-checkers.js';

/** Shape of the errors Express and its body parser pass to error handlers. */
export interface HttpError extends Error {
  status?: number;
  type?: string;
}

export function isInvalidJson(error: HttpError): boolean {
  return error.type === 'entity.parse.failed';
}

export function isClientError(error: HttpError): error is HttpError & { status: number } {
  return (
    !isNil(error.status) &&
    error.status >= StatusCodes.BAD_REQUEST &&
    error.status < StatusCodes.INTERNAL_SERVER_ERROR
  );
}
