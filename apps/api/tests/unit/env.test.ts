import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/shared/infrastructure/config/env.js';

describe('loadEnv', () => {
  it('accepts valid environment variables and applies defaults for NODE_ENV and PORT', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/simple_calendar',
    });

    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/simple_calendar',
    });
  });

  it('parses explicit NODE_ENV, PORT, and postgres:// DATABASE_URL', () => {
    const env = loadEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      DATABASE_URL: 'postgres://user:pass@db.example.com:5432/app',
    });

    expect(env).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      DATABASE_URL: 'postgres://user:pass@db.example.com:5432/app',
    });
  });

  it('throws a descriptive error when DATABASE_URL is missing or empty', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ DATABASE_URL: '   ' })).toThrow(/DATABASE_URL/);
  });

  it('throws when DATABASE_URL is not a valid PostgreSQL connection string', () => {
    expect(() => loadEnv({ DATABASE_URL: 'mysql://localhost:3306/db' })).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ DATABASE_URL: 'not-a-url' })).toThrow(/DATABASE_URL/);
  });

  it.each(['0', '-1', '70000', 'abc', '3000.5', ''])(
    'throws when PORT is invalid (%s)',
    (invalidPort) => {
      expect(() =>
        loadEnv({
          PORT: invalidPort,
          DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/simple_calendar',
        }),
      ).toThrow(/PORT/);
    },
  );

  it('throws when NODE_ENV is outside allowed values', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'staging',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/simple_calendar',
      }),
    ).toThrow(/NODE_ENV/);
  });
});
