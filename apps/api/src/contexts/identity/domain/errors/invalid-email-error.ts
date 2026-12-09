export class InvalidEmailError extends Error {
  constructor(maxLength: number) {
    super(`Email must be a valid address of at most ${maxLength} characters`);
    this.name = 'InvalidEmailError';
  }
}
