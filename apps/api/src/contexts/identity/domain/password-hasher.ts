export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  /** Resolves to `false` for a wrong password or an unusable stored hash; never rejects. */
  verify(plain: string, storedHash: string): Promise<boolean>;
}
