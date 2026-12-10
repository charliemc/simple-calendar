import argon2 from 'argon2';

import type { PasswordHasher } from '#identity/application/ports/password-hasher.js';

export function argon2PasswordHasherBuilder(): PasswordHasher {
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
