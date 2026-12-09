import argon2 from 'argon2';

import type { PasswordHasher } from '#identity/application/ports/password-hasher.js';

export const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$jwggwVp4jCIjbJm2PU62Vg$WuLqTQsLWEdugLM+bQ0EDrFRqZB5vM0egdG0jnSg4Gk';

export function createArgon2PasswordHasher(): PasswordHasher {
  return {
    hash(plain) {
      return argon2.hash(plain);
    },

    async verify(plain, storedHash) {
      try {
        return await argon2.verify(storedHash, plain);
      } catch {
        return false;
      }
    },
  };
}
