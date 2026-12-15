import { InvalidValueError } from '#shared/domain/errors/invalid-value-error.js';

export class InvalidPasswordError extends InvalidValueError {
  constructor(minLength: number, maxLength: number) {
    super(`Password must have between ${minLength} and ${maxLength} printable ASCII characters`);
    this.name = 'InvalidPasswordError';
  }
}
