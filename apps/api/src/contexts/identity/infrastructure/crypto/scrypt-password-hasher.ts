import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { PasswordHasher } from '../../application/ports/password-hasher.js';
import { isNil } from '../../../../shared/utils/type-checkers.js';

const ALGORITHM = 'scrypt';
const HASH_PARAMS = { N: 16_384, r: 8, p: 1 } as const;
const SALT_BYTES = 16;
const KEY_BYTES = 64;

// Sanity bounds for parameters read back from a stored hash, so a corrupted row cannot trigger
// an unbounded computation. Hashes needing more than Node's default scrypt memory limit (32 MiB)
// also fail verification.
const MAX_N = 2 ** 20;
const MAX_R = 16;
const MAX_P = 16;
const SALT_BYTES_RANGE = { min: 16, max: 64 } as const;
const KEY_BYTES_RANGE = { min: 32, max: 64 } as const;

/** A valid hash of a random throwaway value, for timing-safe checks when no professional matches. */
export const DUMMY_PASSWORD_HASH =
  'scrypt$16384$8$1$o39PHBwt+sZx6PpafW6fpA==$MBfwvwgrOUmHbTQCmEf2J807degQLETFliQlI2y0dfl9y5kCloZVvjWyEexsWXGUh3CiDrRJQw3AFEfRt1o0XQ==';

interface ParsedHash {
  params: Required<Pick<ScryptOptions, 'N' | 'r' | 'p'>>;
  salt: Buffer;
  key: Buffer;
}

function deriveKey(
  plain: string,
  salt: Buffer,
  keyBytes: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(plain, salt, keyBytes, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

function parseInteger(value: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return parsed >= min && parsed <= max ? parsed : null;
}

function parseBase64(value: string, range: { min: number; max: number }): Buffer | null {
  const decoded = Buffer.from(value, 'base64');
  // Buffer decoding is lenient: re-encoding rejects anything that is not canonical base64.
  if (decoded.toString('base64') !== value) return null;
  return decoded.length >= range.min && decoded.length <= range.max ? decoded : null;
}

function isPowerOfTwo(value: number): boolean {
  return (value & (value - 1)) === 0;
}

function parseHash(storedHash: string): ParsedHash | null {
  const parts = storedHash.split('$');
  if (parts.length !== 6) return null;
  const [algorithm, rawN, rawR, rawP, rawSalt, rawKey] = parts as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  if (algorithm !== ALGORITHM) return null;

  const N = parseInteger(rawN, 2, MAX_N);
  const r = parseInteger(rawR, 1, MAX_R);
  const p = parseInteger(rawP, 1, MAX_P);
  const salt = parseBase64(rawSalt, SALT_BYTES_RANGE);
  const key = parseBase64(rawKey, KEY_BYTES_RANGE);
  if (isNil(N) || !isPowerOfTwo(N) || isNil(r) || isNil(p) || isNil(salt) || isNil(key)) {
    return null;
  }

  return { params: { N, r, p }, salt, key };
}

export function createScryptPasswordHasher(): PasswordHasher {
  return {
    async hash(plain) {
      const salt = randomBytes(SALT_BYTES);
      const key = await deriveKey(plain, salt, KEY_BYTES, HASH_PARAMS);
      const { N, r, p } = HASH_PARAMS;
      return [ALGORITHM, N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
    },

    async verify(plain, storedHash) {
      const parsed = parseHash(storedHash);
      if (isNil(parsed)) return false;

      try {
        const key = await deriveKey(plain, parsed.salt, parsed.key.length, parsed.params);
        return timingSafeEqual(key, parsed.key);
      } catch {
        return false;
      }
    },
  };
}
