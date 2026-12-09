export class InvalidProfessionalIdError extends Error {
  constructor() {
    super('Professional id must be a UUID');
    this.name = 'InvalidProfessionalIdError';
  }
}
