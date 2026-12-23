import { SignJWT } from 'jose';

import type { TokenService } from '#modules/identity/application/ports/token-service.js';
import type { Clock } from '#modules/shared/domain/ports/clock.js';

const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_HOUR = 3600;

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
      const iat = Math.floor(clock.now().getTime() / MILLISECONDS_PER_SECOND);
      const exp = iat + config.expiresInHours * SECONDS_PER_HOUR;

      const token = await new SignJWT()
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject(professionalId)
        .setIssuedAt(iat)
        .setExpirationTime(exp)
        .sign(key);

      return { token, expiresAt: new Date(exp * MILLISECONDS_PER_SECOND) };
    },
  };
}
