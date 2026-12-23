import type { PasswordHasher } from '#modules/identity/domain/professional/ports/password-hasher.js';

const HASH_PREFIX = 'in-memory-hash:';

export function inMemoryPasswordHasherBuilder(): PasswordHasher {
  return {
    async hash(password) {
      return `${HASH_PREFIX}${password}`;
    },

    async verify(plain, storedHash) {
      return storedHash === `${HASH_PREFIX}${plain}`;
    },
  };
}
