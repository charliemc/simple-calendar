import { createPassword } from '#identity/domain/password.js';

import { argon2PasswordHasherBuilder } from './argon2-password-hasher.js';

const hasher = argon2PasswordHasherBuilder();
const PASSWORD = createPassword('correct horse battery staple');

describe('Argon2PasswordHasher', () => {
  it('verifies a password against its own hash', async () => {
    const hash = await hasher.hash(PASSWORD);

    expect(await hasher.verify(PASSWORD, hash)).toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hasher.hash(PASSWORD);

    expect(await hasher.verify('wrong horse battery staple', hash)).toBe(false);
  });

  it('salts every hash randomly', async () => {
    expect(await hasher.hash(PASSWORD)).not.toBe(await hasher.hash(PASSWORD));
  });

  it('hashes with argon2id', async () => {
    expect(await hasher.hash(PASSWORD)).toMatch(/^\$argon2id\$/);
  });

  it.each([
    ['an empty string', ''],
    ['garbage', 'not-a-hash'],
    ['a truncated hash', '$argon2id$v=19$m=65536,t=3,p=4$'],
  ])('returns false for %s', async (_case, storedHash) => {
    expect(await hasher.verify(PASSWORD, storedHash)).toBe(false);
  });
});
