import {
  createProfessional,
  type CreateProfessionalProps,
  type Professional,
} from './professional.js';

export function aProfessional(overrides: Partial<CreateProfessionalProps> = {}): Professional {
  return createProfessional({
    id: '0f8fad5b-d9cb-469f-a165-70867728950e',
    email: 'owner@example.com',
    name: 'Ada Lovelace',
    passwordHash: 'hash-1',
    ...overrides,
  });
}
