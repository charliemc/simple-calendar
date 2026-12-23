import type { ProfessionalId } from '#modules/shared/domain/professional-id.js';

export interface IssuedToken {
  token: string;
  expiresAt: Date;
}

export interface TokenService {
  issue(professionalId: ProfessionalId): Promise<IssuedToken>;
}
