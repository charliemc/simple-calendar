import { Router } from 'express';

import type { AuthenticateProfessional } from '#modules/identity/application/commands/authenticate-professional.js';
import type { RegisterProfessional } from '#modules/identity/application/commands/register-professional.js';

import { loginControllerBuilder } from './login/login-controller.js';
import { signupControllerBuilder } from './signup/signup-controller.js';

export interface AuthRouterDeps {
  registerProfessional: RegisterProfessional;
  authenticateProfessional: AuthenticateProfessional;
}

export function authRouterBuilder({
  registerProfessional,
  authenticateProfessional,
}: AuthRouterDeps): Router {
  const router = Router();
  router.post('/auth/signup', signupControllerBuilder({ registerProfessional }));
  router.post('/auth/login', loginControllerBuilder({ authenticateProfessional }));
  return router;
}
