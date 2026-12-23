import type { RequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';

import type { AuthenticateProfessional } from '#modules/identity/application/commands/authenticate-professional.js';
import { parseRequest } from '#modules/shared/infrastructure/http/parse-request.js';

import { loginRequestSchema } from './login-request-schema.js';

export interface LoginControllerDeps {
  authenticateProfessional: AuthenticateProfessional;
}

export function loginControllerBuilder({
  authenticateProfessional,
}: LoginControllerDeps): RequestHandler {
  return async function loginController(request, response) {
    const input = parseRequest(loginRequestSchema, request.body);
    const { token, expiresAt } = await authenticateProfessional(input);
    response.status(StatusCodes.OK).json({ token, expiresAt });
  };
}
