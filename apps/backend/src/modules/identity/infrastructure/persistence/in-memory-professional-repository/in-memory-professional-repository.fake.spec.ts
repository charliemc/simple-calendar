import { professionalRepositoryContract } from '#modules/identity/domain/professional/ports/professional-repository.contract.js';

import { inMemoryProfessionalRepositoryBuilder } from './in-memory-professional-repository.fake.js';

describe('in-memory ProfessionalRepository', () => {
  professionalRepositoryContract(async () => inMemoryProfessionalRepositoryBuilder());
});
