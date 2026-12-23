import { SignJWT } from 'jose';

import type { TokenService } from '#modules/identity/application/ports/token-service.js';
import type { Clock } from '#modules/shared/domain/ports/clock.js';

export interface JoseTokenServiceConfig {
  secret: string;
  expiresInHours: number;
}

export interface JoseTokenServiceDeps {
  config: JoseTokenServiceConfig;
  clock: Clock;
}

export function joseTokenServiceBuilder({ config, clock }: JoseTokenServiceDeps): TokenService {
  const key = new TextEncoder().encode(config.secret);

  return {
    async issue(professionalId) {
      const token = await new SignJWT()
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject(professionalId)
        .sign(key);

      return { token, expiresAt: clock.now() };
    },
  };
}
