export class IdAlreadyInUseError extends Error {
  constructor() {
    super('Id is already in use');
    this.name = 'IdAlreadyInUseError';
  }
}
