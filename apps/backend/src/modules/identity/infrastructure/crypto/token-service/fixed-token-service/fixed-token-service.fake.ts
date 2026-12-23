import type {
  IssuedToken,
  TokenService,
} from '#modules/identity/application/ports/token-service.js';

export function fixedTokenService(issuedToken: IssuedToken): TokenService {
  return {
    async issue() {
      return issuedToken;
    },
  };
}
