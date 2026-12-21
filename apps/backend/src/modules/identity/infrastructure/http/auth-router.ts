import { Router } from 'express';

import type { RegisterProfessional } from '#modules/identity/application/commands/register-professional.js';

import { signupControllerBuilder } from './signup/signup-controller.js';

export interface AuthRouterDeps {
  registerProfessional: RegisterProfessional;
}

export function authRouterBuilder({ registerProfessional }: AuthRouterDeps): Router {
  const router = Router();
  router.post('/auth/signup', signupControllerBuilder({ registerProfessional }));
  return router;
}
