import { loadEnv } from './env.js';

const VALID_ENV = {
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/simple_calendar',
  JWT_SECRET: 'a-test-secret-of-at-least-32-characters',
};

describe('loadEnv', () => {
  it('accepts valid environment variables and applies defaults for the optional ones', () => {
    expect(loadEnv(VALID_ENV)).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/simple_calendar',
      JWT_SECRET: 'a-test-secret-of-at-least-32-characters',
      JWT_EXPIRES_IN_HOURS: 8,
    });
  });

  it('parses explicit NODE_ENV, PORT, postgres:// DATABASE_URL and JWT_EXPIRES_IN_HOURS', () => {
    const env = loadEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      DATABASE_URL: 'postgres://user:pass@db.example.com:5432/app',
      JWT_SECRET: 'another-secret-of-at-least-32-characters',
      JWT_EXPIRES_IN_HOURS: '12',
    });

    expect(env).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      DATABASE_URL: 'postgres://user:pass@db.example.com:5432/app',
      JWT_SECRET: 'another-secret-of-at-least-32-characters',
      JWT_EXPIRES_IN_HOURS: 12,
    });
  });

  it('throws a descriptive error when DATABASE_URL is missing or empty', () => {
    expect(() => loadEnv({ ...VALID_ENV, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ ...VALID_ENV, DATABASE_URL: '   ' })).toThrow(/DATABASE_URL/);
  });

  it('throws when DATABASE_URL is not a valid PostgreSQL connection string', () => {
    expect(() => loadEnv({ ...VALID_ENV, DATABASE_URL: 'mysql://localhost:3306/db' })).toThrow(
      /DATABASE_URL/,
    );
    expect(() => loadEnv({ ...VALID_ENV, DATABASE_URL: 'not-a-url' })).toThrow(/DATABASE_URL/);
  });

  it.each(['0', '-1', '70000', 'abc', '3000.5', ''])(
    'throws when PORT is invalid (%s)',
    (invalidPort) => {
      expect(() => loadEnv({ ...VALID_ENV, PORT: invalidPort })).toThrow(/PORT/);
    },
  );

  it('throws when NODE_ENV is outside allowed values', () => {
    expect(() => loadEnv({ ...VALID_ENV, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('throws when JWT_SECRET is missing', () => {
    expect(() => loadEnv({ ...VALID_ENV, JWT_SECRET: undefined })).toThrow(/JWT_SECRET/);
  });

  it('throws when JWT_SECRET is shorter than 32 characters, without showing its value', () => {
    const shortSecret = 'x'.repeat(31);
    function act() {
      return loadEnv({ ...VALID_ENV, JWT_SECRET: shortSecret });
    }

    expect(act).toThrow(/JWT_SECRET/);
    expect(act).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(shortSecret) }),
    );
  });

  it.each(['0', '-1', '1.5', '8h'])(
    'throws when JWT_EXPIRES_IN_HOURS is not a positive integer (%s)',
    (invalidHours) => {
      expect(() => loadEnv({ ...VALID_ENV, JWT_EXPIRES_IN_HOURS: invalidHours })).toThrow(
        /JWT_EXPIRES_IN_HOURS/,
      );
    },
  );
});
