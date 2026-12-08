import type { Email } from './email.js';
import type { Professional } from './professional.js';

export interface ProfessionalRepository {
  findByEmail(email: Email): Promise<Professional | null>;
  save(professional: Professional): Promise<void>;
}
