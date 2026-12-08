import type { Email } from './email.js';
import type { Professional } from './professional.js';

export interface ProfessionalRepository {
  findByEmail(email: Email): Promise<Professional | null>;
  /** Inserts the professional, or updates it when its id already exists. */
  save(professional: Professional): Promise<void>;
}
