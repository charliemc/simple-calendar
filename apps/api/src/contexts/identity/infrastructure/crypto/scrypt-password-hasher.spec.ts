import { randomBytes, scryptSync } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { createScryptPasswordHasher, DUMMY_PASSWORD_HASH } from './scrypt-password-hasher.js';

const hasher = createScryptPasswordHasher();
const PASSWORD = 'correct horse battery staple';

function buildHash({
  N = 1024,
  r = 8,
  p = 1,
  saltBytes = 16,
  keyBytes = 64,
}: { N?: number; r?: number; p?: number; saltBytes?: number; keyBytes?: number } = {}): string {
  const salt = randomBytes(saltBytes);
  const key = scryptSync(PASSWORD, salt, keyBytes, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

describe('ScryptPasswordHasher', () => {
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

  it('stores the parameters, a 16-byte salt and a 64-byte key in a self-describing format', async () => {
    const hash = await hasher.hash(PASSWORD);
    const [algorithm, N, r, p, salt, key, ...rest] = hash.split('$');

    expect({ algorithm, N, r, p, rest }).toEqual({
      algorithm: 'scrypt',
      N: '16384',
      r: '8',
      p: '1',
      rest: [],
    });
    expect(Buffer.from(salt ?? '', 'base64')).toHaveLength(16);
    expect(Buffer.from(key ?? '', 'base64')).toHaveLength(64);
  });

  it('reads the parameters back from the stored hash', async () => {
    const hash = buildHash({ N: 1024, r: 4, p: 2, saltBytes: 32, keyBytes: 32 });

    expect(await hasher.verify(PASSWORD, hash)).toBe(true);
    expect(await hasher.verify('wrong horse battery staple', hash)).toBe(false);
  });

  it.each([
    ['an empty string', ''],
    ['garbage', 'not-a-hash'],
    ['another algorithm', buildHash().replace(/^scrypt/, 'bcrypt')],
    ['a missing part', buildHash().split('$').slice(0, 5).join('$')],
    ['an extra part', `${buildHash()}$extra`],
    ['a non-numeric N', buildHash().replace('$1024$', '$abc$')],
    ['a decimal N', buildHash().replace('$1024$', '$1024.0$')],
    ['invalid base64', buildHash().replace(/\$[^$]+$/, '$***')],
  ])('returns false for %s', async (_case, storedHash) => {
    expect(await hasher.verify(PASSWORD, storedHash)).toBe(false);
  });

  it.each([
    ['N not a power of two', buildHash({ N: 1024 }).replace('$1024$', '$1000$')],
    ['N above 2^20', buildHash({ N: 1024 }).replace('$1024$', `$${2 ** 21}$`)],
    ['N below 2', buildHash({ N: 1024 }).replace('$1024$', '$1$')],
    ['r of 0', buildHash().replace('$1024$8$', '$1024$0$')],
    ['r above 16', buildHash({ r: 17 })],
    ['p of 0', buildHash().replace('$8$1$', '$8$0$')],
    ['p above 16', buildHash({ p: 17 })],
    ['a salt shorter than 16 bytes', buildHash({ saltBytes: 8 })],
    ['a salt longer than 64 bytes', buildHash({ saltBytes: 65 })],
    ['a key shorter than 32 bytes', buildHash({ keyBytes: 16 })],
    ['a key longer than 64 bytes', buildHash({ keyBytes: 65 })],
  ])('returns false for out-of-bounds parameters: %s', async (_case, storedHash) => {
    expect(await hasher.verify(PASSWORD, storedHash)).toBe(false);
  });

  it('returns false when in-bounds parameters need more memory than scrypt allows', async () => {
    // 128 * N * r = 1 GiB, above Node's default 32 MiB scrypt memory limit.
    const hash = buildHash().replace('$1024$', `$${2 ** 20}$`);

    expect(await hasher.verify(PASSWORD, hash)).toBe(false);
  });

  it('exports a well-formed dummy hash that matches no password', async () => {
    expect(DUMMY_PASSWORD_HASH).toMatch(/^scrypt\$16384\$8\$1\$[^$]+\$[^$]+$/);
    expect(await hasher.verify(PASSWORD, DUMMY_PASSWORD_HASH)).toBe(false);
  });
});
