import type { RequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';

import type { RegisterProfessional } from '#modules/identity/application/commands/register-professional.js';
import { EmailAlreadyRegisteredError } from '#modules/identity/domain/professional/errors/email-already-registered-error.js';
import { ValidationError } from '#modules/shared/domain/errors/validation-error.js';
import { parseRequest } from '#modules/shared/infrastructure/http/parse-request.js';
import { badRequest, conflict } from '#shared/http/http-error.js';

import { signupRequestSchema } from './signup-request-schema.js';

export interface SignupControllerDeps {
  registerProfessional: RegisterProfessional;
}

export function signupControllerBuilder({
  registerProfessional,
}: SignupControllerDeps): RequestHandler {
  return async function signupController(request, response, next) {
    try {
      const input = parseRequest(signupRequestSchema, request.body);
      const { id } = await registerProfessional(input);
      response.status(StatusCodes.CREATED).json({ id });
    } catch (error) {
      if (error instanceof ValidationError) {
        next(badRequest(error.message, error.issues));
      } else if (error instanceof EmailAlreadyRegisteredError) {
        next(conflict(error.message));
      } else {
        next(error);
      }
    }
  };
}
