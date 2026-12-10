import { describe, expect, it } from 'vitest';

import { type HttpError, isClientError, isInvalidJson } from './http-error.js';

function httpError(props: Partial<HttpError>): HttpError {
  return Object.assign(new Error('failure'), props);
}

describe('isInvalidJson', () => {
  it('matches a body parser JSON failure', () => {
    expect(isInvalidJson(httpError({ type: 'entity.parse.failed' }))).toBe(true);
  });

  it('ignores other failure types', () => {
    expect(isInvalidJson(httpError({ type: 'entity.too.large' }))).toBe(false);
  });
});

describe('isClientError', () => {
  it.each([400, 413, 499])('matches status %i', (status) => {
    expect(isClientError(httpError({ status }))).toBe(true);
  });

  it.each([399, 500])('ignores status %i', (status) => {
    expect(isClientError(httpError({ status }))).toBe(false);
  });

  it('ignores an error without a status', () => {
    expect(isClientError(httpError({}))).toBe(false);
  });
});
