import type { Express } from 'express';

import type { Modules } from '#modules/compose-modules.js';
import { authRouterBuilder } from '#modules/identity/infrastructure/http/auth-router.js';

import { createApp } from './create-app.js';
import type { HealthCheck } from './health/health-check.js';

export interface AppDeps {
  healthChecks: HealthCheck[];
  modules: Modules;
}

export function composeApp({ healthChecks, modules }: AppDeps): Express {
  return createApp({ healthChecks, routers: [authRouterBuilder(modules.identity)] });
}
