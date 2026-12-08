const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ProfessionalId = string & { readonly __brand: 'ProfessionalId' };

export class InvalidProfessionalIdError extends Error {
  constructor() {
    super('Professional id must be a UUID');
    this.name = 'InvalidProfessionalIdError';
  }
}

export function createProfessionalId(raw: string): ProfessionalId {
  if (!UUID_PATTERN.test(raw)) {
    throw new InvalidProfessionalIdError();
  }

  return raw.toLowerCase() as ProfessionalId;
}
