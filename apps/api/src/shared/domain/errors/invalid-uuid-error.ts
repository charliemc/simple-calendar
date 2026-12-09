export class InvalidUuidError extends Error {
  constructor() {
    super('Id must be a UUID');
    this.name = 'InvalidUuidError';
  }
}
