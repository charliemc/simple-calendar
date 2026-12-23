import { jwtVerify } from 'jose';

import { tokenServiceContract } from '#modules/identity/application/ports/token-service.contract.js';
import { createId } from '#modules/shared/domain/id.js';
import type { ProfessionalId } from '#modules/shared/domain/professional-id.js';
import { fixedClock } from '#modules/shared/infrastructure/runtime/clock/fixed-clock/fixed-clock.fake.js';

import { joseTokenServiceBuilder } from './jose-token-service.js';

const CONFIG = { secret: 'a-test-secret-of-at-least-32-characters', expiresInHours: 2 };
const KEY = new TextEncoder().encode(CONFIG.secret);
const NOW = new Date('2026-01-15T10:00:00.999Z');
const PROFESSIONAL_ID: ProfessionalId = createId('0f8fad5b-d9cb-469f-a165-70867728950e');

describe('JoseTokenService', () => {
  tokenServiceContract(() => joseTokenServiceBuilder({ config: CONFIG, clock: fixedClock(NOW) }));

  describe('jose only', () => {
    it('signs an HS256 JWT that identifies the professional', async () => {
      const tokenService = joseTokenServiceBuilder({ config: CONFIG, clock: fixedClock(NOW) });

      const { token } = await tokenService.issue(PROFESSIONAL_ID);

      const { protectedHeader, payload } = await jwtVerify(token, KEY, { currentDate: NOW });
      expect(protectedHeader).toEqual({ alg: 'HS256', typ: 'JWT' });
      expect(payload.sub).toBe(PROFESSIONAL_ID);
    });

    it('expires the configured hours after the current time, in whole seconds', async () => {
      const tokenService = joseTokenServiceBuilder({ config: CONFIG, clock: fixedClock(NOW) });

      const { token, expiresAt } = await tokenService.issue(PROFESSIONAL_ID);

      const { payload } = await jwtVerify(token, KEY, { currentDate: NOW });
      expect(payload.iat).toBe(Date.parse('2026-01-15T10:00:00.000Z') / 1000);
      expect(payload.exp).toBe(Date.parse('2026-01-15T12:00:00.000Z') / 1000);
      expect(expiresAt).toEqual(new Date('2026-01-15T12:00:00.000Z'));
    });
  });
});
