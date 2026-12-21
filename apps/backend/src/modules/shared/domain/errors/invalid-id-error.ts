export class InvalidIdError extends Error {
  constructor() {
    super('Id must be a UUID');
    this.name = 'InvalidIdError';
  }
}
