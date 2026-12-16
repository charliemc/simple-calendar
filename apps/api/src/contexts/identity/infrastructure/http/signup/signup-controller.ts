import type { RequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';

import type { RegisterProfessional } from '#identity/application/commands/register-professional.js';
import { ValidationError } from '#shared/domain/errors/validation-error.js';
import { badRequest } from '#shared/infrastructure/http/http-error.js';
import { parseRequest } from '#shared/infrastructure/http/parse-request.js';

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
      } else {
        next(error);
      }
    }
  };
}
