export class InvalidProfessionalNameError extends Error {
  constructor(maxLength: number) {
    super(`Professional name must have between 1 and ${maxLength} characters`);
    this.name = 'InvalidProfessionalNameError';
  }
}
