import { inMemoryProfessionalRepositoryBuilder } from './in-memory-professional-repository.fake.js';
import { professionalRepositoryContract } from './professional-repository.contract.js';

describe('in-memory ProfessionalRepository', () => {
  professionalRepositoryContract(async () => inMemoryProfessionalRepositoryBuilder());
});
