import { inMemoryPasswordHasherBuilder } from './in-memory-password-hasher.fake.js';
import { passwordHasherContract } from './password-hasher.contract.js';

describe('in-memory PasswordHasher', () => {
  passwordHasherContract(() => inMemoryPasswordHasherBuilder());
});
