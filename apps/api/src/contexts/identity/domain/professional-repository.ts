import type { Nullable } from '../../../shared/utils/nullable.js';
import type { Email } from './email.js';
import type { Professional } from './professional.js';

export interface ProfessionalRepository {
  findByEmail(email: Email): Promise<Nullable<Professional>>;
  save(professional: Professional): Promise<void>;
}
