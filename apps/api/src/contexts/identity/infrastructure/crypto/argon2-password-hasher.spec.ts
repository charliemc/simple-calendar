import { createPassword } from '#identity/domain/password.js';
import { passwordHasherContract } from '#identity/domain/password-hasher.contract.js';

import { argon2PasswordHasherBuilder } from './argon2-password-hasher.js';

describe('Argon2PasswordHasher', () => {
  passwordHasherContract(() => argon2PasswordHasherBuilder());

  describe('argon2 only', () => {
    const hasher = argon2PasswordHasherBuilder();
    const password = createPassword('correct horse battery staple');

    it('salts every hash randomly', async () => {
      expect(await hasher.hash(password)).not.toBe(await hasher.hash(password));
    });

    it('hashes with argon2id', async () => {
      expect(await hasher.hash(password)).toMatch(/^\$argon2id\$/);
    });

    it.each([
      ['an empty string', ''],
      ['garbage', 'not-a-hash'],
      ['a truncated hash', '$argon2id$v=19$m=65536,t=3,p=4$'],
    ])('returns false for %s', async (_case, storedHash) => {
      expect(await hasher.verify(password, storedHash)).toBe(false);
    });
  });
});
