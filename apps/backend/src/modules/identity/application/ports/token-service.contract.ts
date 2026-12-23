import { createId } from '#modules/shared/domain/id.js';
import type { ProfessionalId } from '#modules/shared/domain/professional-id.js';

import type { TokenService } from './token-service.js';

export function tokenServiceContract(makeTokenService: () => TokenService): void {
  it('issues a token with its expiry date', async () => {
    const professionalId: ProfessionalId = createId('0f8fad5b-d9cb-469f-a165-70867728950e');

    expect(await makeTokenService().issue(professionalId)).toEqual({
      token: expect.stringMatching(/./),
      expiresAt: expect.any(Date),
    });
  });
}
