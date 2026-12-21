import { createPassword } from '#modules/identity/domain/professional/password.js';

import type { PasswordHasher } from './password-hasher.js';

export function passwordHasherContract(makePasswordHasher: () => PasswordHasher): void {
  const password = createPassword('correct horse battery staple');
  let hasher: PasswordHasher;

  beforeEach(() => {
    hasher = makePasswordHasher();
  });

  it('verifies a password against its own hash', async () => {
    const hash = await hasher.hash(password);

    expect(await hasher.verify(password, hash)).toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hasher.hash(password);

    expect(await hasher.verify('wrong horse battery staple', hash)).toBe(false);
  });
}
