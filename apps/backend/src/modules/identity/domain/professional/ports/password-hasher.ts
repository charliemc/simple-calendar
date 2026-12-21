import type { Password } from '#modules/identity/domain/professional/password.js';

export interface PasswordHasher {
  hash(password: Password): Promise<string>;
  /** Resolves to `false` for a wrong password or an unusable stored hash; never rejects. */
  verify(plain: string, storedHash: string): Promise<boolean>;
}
