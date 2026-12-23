import { InvalidValueError } from '#modules/shared/domain/errors/invalid-value-error.js';
import { countCodePoints } from '#shared/utils/string.js';

const MAX_NAME_LENGTH = 100;
const CONTROL_CHARACTER_PATTERN = /\p{Cc}/u;

export type ProfessionalName = string & { readonly __brand: 'ProfessionalName' };

export function createProfessionalName(raw: string): ProfessionalName {
  const trimmed = raw.trim();
  const length = countCodePoints(trimmed);

  if (length === 0 || length > MAX_NAME_LENGTH || CONTROL_CHARACTER_PATTERN.test(trimmed)) {
    throw new InvalidValueError(
      `Professional name must have between 1 and ${MAX_NAME_LENGTH} characters and no control characters`,
    );
  }

  return trimmed as ProfessionalName;
}
