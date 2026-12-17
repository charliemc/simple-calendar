import { StatusCodes } from 'http-status-codes';

export interface BodyParserError extends Error {
  status: number;
  type: string;
}

export function isBodyParserError(error: Error): error is BodyParserError {
  return 'status' in error && 'type' in error;
}

export function isInvalidJson(error: BodyParserError): boolean {
  return error.type === 'entity.parse.failed';
}

export function isClientError(error: BodyParserError): boolean {
  return (
    error.status >= StatusCodes.BAD_REQUEST && error.status < StatusCodes.INTERNAL_SERVER_ERROR
  );
}
