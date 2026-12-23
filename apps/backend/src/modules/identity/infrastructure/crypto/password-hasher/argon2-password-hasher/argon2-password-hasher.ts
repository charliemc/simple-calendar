import argon2 from 'argon2';

import type { PasswordHasher } from '#modules/identity/domain/professional/ports/password-hasher.js';

export function argon2PasswordHasherBuilder(): PasswordHasher {
  return {
    hash(password) {
      return argon2.hash(password);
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
