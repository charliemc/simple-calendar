import type { Email } from '#modules/identity/domain/professional/email.js';
import type { Professional } from '#modules/identity/domain/professional/professional.js';
import type { Nullable } from '#shared/utils/nullable.js';

export interface ProfessionalRepository {
  findByEmail(email: Email): Promise<Nullable<Professional>>;
  /**
   * @throws {EmailAlreadyRegisteredError} when another professional already has the email.
   * @throws {IdAlreadyInUseError} when a professional with the same id is already stored.
   */
  save(professional: Professional): Promise<void>;
}
