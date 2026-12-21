import { passwordHasherContract } from '#modules/identity/domain/professional/ports/password-hasher.contract.js';

import { inMemoryPasswordHasherBuilder } from './in-memory-password-hasher.fake.js';

describe('in-memory PasswordHasher', () => {
  passwordHasherContract(() => inMemoryPasswordHasherBuilder());
});
