import { type BodyParserError, isClientError, isInvalidJson } from './http-error.js';

function bodyParserError(props: Partial<BodyParserError>): BodyParserError {
  return Object.assign(new Error('failure'), props);
}

describe('isInvalidJson', () => {
  it('matches a body parser JSON failure', () => {
    expect(isInvalidJson(bodyParserError({ type: 'entity.parse.failed' }))).toBe(true);
  });

  it('ignores other failure types', () => {
    expect(isInvalidJson(bodyParserError({ type: 'entity.too.large' }))).toBe(false);
  });
});

describe('isClientError', () => {
  it.each([400, 413, 499])('matches status %i', (status) => {
    expect(isClientError(bodyParserError({ status }))).toBe(true);
  });

  it.each([399, 500])('ignores status %i', (status) => {
    expect(isClientError(bodyParserError({ status }))).toBe(false);
  });

  it('ignores an error without a status', () => {
    expect(isClientError(bodyParserError({}))).toBe(false);
  });
});
