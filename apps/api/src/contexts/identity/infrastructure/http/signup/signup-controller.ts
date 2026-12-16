import type { RequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';

import type { RegisterProfessional } from '#identity/application/commands/register-professional.js';
import { parseRequest } from '#shared/infrastructure/http/parse-request.js';

import { signupRequestSchema } from './signup-request-schema.js';

export interface SignupControllerDeps {
  registerProfessional: RegisterProfessional;
}

export function signupControllerBuilder({
  registerProfessional,
}: SignupControllerDeps): RequestHandler {
  return async function signupController(request, response) {
    const input = parseRequest(signupRequestSchema, request.body);
    const { id } = await registerProfessional(input);
    response.status(StatusCodes.CREATED).json({ id });
  };
}
