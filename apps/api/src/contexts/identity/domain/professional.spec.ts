import { InvalidIdError } from '#shared/domain/errors/invalid-id-error.js';
import { ValidationError } from '#shared/domain/errors/validation-error.js';

import { createProfessional, type CreateProfessionalProps } from './professional.js';

const PROPS: CreateProfessionalProps = {
  id: '0F8FAD5B-D9CB-469F-A165-70867728950E',
  email: ' Owner@Example.com ',
  name: ' Ada Lovelace ',
  passwordHash: 'hash-1',
};

describe('createProfessional', () => {
  it('builds a professional from raw values, normalizing its value objects', () => {
    expect(createProfessional(PROPS)).toEqual({
      id: '0f8fad5b-d9cb-469f-a165-70867728950e',
      email: 'owner@example.com',
      name: 'Ada Lovelace',
      passwordHash: 'hash-1',
    });
  });

  it('rejects an invalid id', () => {
    expect(() => createProfessional({ ...PROPS, id: 'not-a-uuid' })).toThrow(InvalidIdError);
  });

  it('reports an invalid email and name together in one ValidationError', () => {
    function act() {
      return createProfessional({ ...PROPS, email: 'not-an-email', name: ' ' });
    }

    expect(act).toThrow(ValidationError);
    expect(act).toThrow(
      expect.objectContaining({
        issues: [
          expect.objectContaining({ field: 'email' }),
          expect.objectContaining({ field: 'name' }),
        ],
      }),
    );
  });
});
