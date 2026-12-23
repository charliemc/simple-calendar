import type {
  IssuedToken,
  TokenService,
} from '#modules/identity/application/ports/token-service.js';
import { createEmail } from '#modules/identity/domain/professional/email.js';
import { InvalidCredentialsError } from '#modules/identity/domain/professional/errors/invalid-credentials-error.js';
import type { PasswordHasher } from '#modules/identity/domain/professional/ports/password-hasher.js';
import type { ProfessionalRepository } from '#modules/identity/domain/professional/ports/professional-repository.js';
import { validateFields } from '#modules/shared/domain/validate-fields.js';
import { isNil } from '#shared/utils/type-checkers.js';

export interface AuthenticateProfessionalInput {
  email: string;
  password: string;
}

export type AuthenticateProfessional = (
  input: AuthenticateProfessionalInput,
) => Promise<IssuedToken>;

export interface AuthenticateProfessionalDeps {
  professionalRepository: ProfessionalRepository;
  passwordHasher: PasswordHasher;
  tokenService: TokenService;
}

export function authenticateProfessionalBuilder({
  professionalRepository,
  passwordHasher,
  tokenService,
}: AuthenticateProfessionalDeps): AuthenticateProfessional {
  return async function authenticateProfessional(input) {
    const { email } = validateFields({ email: () => createEmail(input.email) });

    const professional = await professionalRepository.findByEmail(email);
    if (isNil(professional)) {
      throw new InvalidCredentialsError();
    }

    const passwordMatches = await passwordHasher.verify(input.password, professional.passwordHash);
    if (!passwordMatches) {
      throw new InvalidCredentialsError();
    }

    return tokenService.issue(professional.id);
  };
}
