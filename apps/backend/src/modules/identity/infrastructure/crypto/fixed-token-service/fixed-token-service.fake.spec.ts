import { tokenServiceContract } from '#modules/identity/application/ports/token-service.contract.js';

import { fixedTokenService } from './fixed-token-service.fake.js';

describe('fixed TokenService', () => {
  tokenServiceContract(() =>
    fixedTokenService({
      token: 'issued-token',
      expiresAt: new Date('2026-01-15T18:00:00.000Z'),
    }),
  );
});
