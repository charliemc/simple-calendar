import { describe, expect, it } from 'vitest';

import { PasswordPolicyViolationError } from './errors/password-policy-violation-error.js';
import { assertPasswordPolicy } from './password-policy.js';

describe('assertPasswordPolicy', () => {
  it.each([12, 128])('accepts %i code points', (length) => {
    expect(() => assertPasswordPolicy('a'.repeat(length))).not.toThrow();
  });

  it.each([0, 11, 129])('rejects %i code points', (length) => {
    expect(() => assertPasswordPolicy('a'.repeat(length))).toThrow(PasswordPolicyViolationError);
  });

  // Each emoji is 2 UTF-16 code units but 1 code point.
  it('accepts 12 emoji, counting code points rather than UTF-16 code units', () => {
    expect(() => assertPasswordPolicy('🔑'.repeat(12))).not.toThrow();
  });

  it('rejects 11 emoji, counting code points rather than UTF-16 code units', () => {
    expect(() => assertPasswordPolicy('🔑'.repeat(11))).toThrow(PasswordPolicyViolationError);
  });

  it('describes the rule without echoing the password', () => {
    const password = 'too-short';

    expect(() => assertPasswordPolicy(password)).toThrow(
      expect.objectContaining({
        message: expect.stringMatching(/12.*128/),
      }),
    );
    expect(() => assertPasswordPolicy(password)).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(password) }),
    );
  });
});
