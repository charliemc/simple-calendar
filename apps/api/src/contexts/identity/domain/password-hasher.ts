import type { Password } from './password.js';

export interface PasswordHasher {
  hash(password: Password): Promise<string>;
  /** Resolves to `false` for a wrong password or an unusable stored hash; never rejects. */
  verify(plain: string, storedHash: string): Promise<boolean>;
}
