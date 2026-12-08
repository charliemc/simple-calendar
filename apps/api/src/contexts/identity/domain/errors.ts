// Domain errors never echo the rejected input: it may be a password or other sensitive data.

export class InvalidEmailError extends Error {
  constructor() {
    super('Email must be a valid address of at most 254 characters');
    this.name = 'InvalidEmailError';
  }
}

export class PasswordPolicyViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PasswordPolicyViolationError';
  }
}
