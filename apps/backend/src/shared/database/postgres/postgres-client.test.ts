import { silenceConsoleError } from '#test-support/console.js';
import { testDatabaseUrl } from '#test-support/test-database.js';

import { postgresClientBuilder } from './postgres-client.js';

describe('PostgresClient', () => {
  it('keeps answering after PostgreSQL closes an idle connection', async () => {
    const log = silenceConsoleError();
    const postgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });
    const otherPostgres = postgresClientBuilder({ config: { url: testDatabaseUrl() } });
    const [connection] = await postgres.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');

    await otherPostgres.query('SELECT pg_terminate_backend($1)', [connection?.pid]);
    await vi.waitFor(() => expect(log).toHaveBeenCalled());

    expect(await postgres.query('SELECT 1 AS value')).toEqual([{ value: 1 }]);
    await postgres.close();
    await otherPostgres.close();
  });
});
