export interface FieldIssue {
  field: string;
  message: string;
}

export const VALIDATION_FAILED_MESSAGE = 'Validation failed';

export class ValidationError extends Error {
  constructor(readonly issues: FieldIssue[]) {
    super(VALIDATION_FAILED_MESSAGE);
    this.name = 'ValidationError';
  }
}
