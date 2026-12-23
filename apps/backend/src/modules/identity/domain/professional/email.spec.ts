import { InvalidValueError } from '#modules/shared/domain/errors/invalid-value-error.js';

import { createEmail } from './email.js';

function emailOfLength(length: number): string {
  const domain = '@example.com';
  return 'a'.repeat(length - domain.length) + domain;
}

describe('createEmail', () => {
  it('trims and lowercases the input', () => {
    expect(createEmail('  Owner@Example.COM ')).toBe('owner@example.com');
  });

  it('treats differently cased inputs as the same email', () => {
    expect(createEmail('Owner@Example.com') === createEmail('owner@example.com')).toBe(true);
  });

  it('accepts subdomains and plus addressing', () => {
    expect(createEmail('first.last+tag@mail.example.co.uk')).toBe(
      'first.last+tag@mail.example.co.uk',
    );
  });

  it.each([
    '',
    '   ',
    'owner',
    'owner@',
    '@example.com',
    'owner@example',
    'owner@@example.com',
    'owner@exa@mple.com',
    'own er@example.com',
    'own\u0000er@example.com',
    'owner@example..com',
    'owner@.example.com',
    'owner@example.com.',
  ])('rejects %j', (raw) => {
    expect(() => createEmail(raw)).toThrow(InvalidValueError);
  });

  it('accepts an email of 254 characters', () => {
    expect(() => createEmail(emailOfLength(254))).not.toThrow();
  });

  it('rejects an email of 255 characters', () => {
    expect(() => createEmail(emailOfLength(255))).toThrow(InvalidValueError);
  });

  it('states the rule in the error message, without the rejected input', () => {
    expect(() => createEmail('leaked-value')).toThrow(
      new InvalidValueError('Email must be a valid address of at most 254 characters'),
    );
  });
});
