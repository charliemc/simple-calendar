import { InvalidProfessionalNameError } from './errors/invalid-professional-name-error.js';

const MAX_NAME_LENGTH = 100;

export type ProfessionalName = string & { readonly __brand: 'ProfessionalName' };

export function createProfessionalName(raw: string): ProfessionalName {
  const trimmed = raw.trim();
  const length = [...trimmed].length;

  if (length === 0 || length > MAX_NAME_LENGTH) {
    throw new InvalidProfessionalNameError(MAX_NAME_LENGTH);
  }

  return trimmed as ProfessionalName;
}
