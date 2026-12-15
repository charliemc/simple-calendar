import { InvalidValueError } from '#shared/domain/errors/invalid-value-error.js';

export class InvalidProfessionalNameError extends InvalidValueError {
  constructor(maxLength: number) {
    super(`Professional name must have between 1 and ${maxLength} characters`);
    this.name = 'InvalidProfessionalNameError';
  }
}
