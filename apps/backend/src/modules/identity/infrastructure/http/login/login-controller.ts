import type { RequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';

import type { AuthenticateProfessional } from '#modules/identity/application/commands/authenticate-professional.js';
import { InvalidCredentialsError } from '#modules/identity/domain/professional/errors/invalid-credentials-error.js';
import { ValidationError } from '#modules/shared/domain/errors/validation-error.js';
import { parseRequest } from '#modules/shared/infrastructure/http/parse-request.js';
import { badRequest, unauthorized } from '#shared/http/http-error.js';

import { loginRequestSchema } from './login-request-schema.js';

export interface LoginControllerDeps {
  authenticateProfessional: AuthenticateProfessional;
}

export function loginControllerBuilder({
  authenticateProfessional,
}: LoginControllerDeps): RequestHandler {
  return async function loginController(request, response, next) {
    try {
      const input = parseRequest(loginRequestSchema, request.body);
      const { token, expiresAt } = await authenticateProfessional(input);
      response.status(StatusCodes.OK).json({ token, expiresAt });
    } catch (error) {
      if (error instanceof ValidationError) {
        next(badRequest(error.message, error.issues));
      } else if (error instanceof InvalidCredentialsError) {
        next(unauthorized(error.message));
      } else {
        next(error);
      }
    }
  };
}
