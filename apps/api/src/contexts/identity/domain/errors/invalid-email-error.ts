import { InvalidValueError } from '#shared/domain/errors/invalid-value-error.js';

export class InvalidEmailError extends InvalidValueError {
  constructor(maxLength: number) {
    super(`Email must be a valid address of at most ${maxLength} characters`);
    this.name = 'InvalidEmailError';
  }
}
