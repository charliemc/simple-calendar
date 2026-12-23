export class TransactionFailedError extends Error {
  constructor(options: ErrorOptions) {
    super('Nothing was saved: an error inside the transaction was caught', options);
    this.name = 'TransactionFailedError';
  }
}
