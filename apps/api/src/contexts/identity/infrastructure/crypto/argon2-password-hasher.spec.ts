import { describe, expect, it } from 'vitest';

import { createArgon2PasswordHasher, DUMMY_PASSWORD_HASH } from './argon2-password-hasher.js';

const hasher = createArgon2PasswordHasher();
const PASSWORD = 'correct horse battery staple';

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
    ['a truncated hash', DUMMY_PASSWORD_HASH.slice(0, 30)],
  ])('returns false for %s', async (_case, storedHash) => {
    expect(await hasher.verify(PASSWORD, storedHash)).toBe(false);
  });

  it('exports a well-formed dummy hash that matches no password', async () => {
    expect(DUMMY_PASSWORD_HASH).toMatch(/^\$argon2id\$/);
    expect(await hasher.verify(PASSWORD, DUMMY_PASSWORD_HASH)).toBe(false);
  });
});
