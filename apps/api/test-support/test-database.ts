const DEFAULT_TEST_DATABASE_URL =
  'postgresql://postgres:postgres@localhost:5432/simple_calendar_test';

export function testDatabaseUrl(): string {
  const url = process.env['TEST_DATABASE_URL'] ?? DEFAULT_TEST_DATABASE_URL;

  // Guards against ever running integration tests against a development or production database.
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must point to a database whose name ends with "_test"');
  }

  return url;
}
