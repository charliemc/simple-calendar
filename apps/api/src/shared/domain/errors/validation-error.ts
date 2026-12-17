export interface FieldIssue {
  field: string;
  message: string;
}

export class ValidationError extends Error {
  constructor(readonly issues: FieldIssue[]) {
    super('Validation failed');
    this.name = 'ValidationError';
  }
}
