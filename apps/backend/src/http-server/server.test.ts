import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { type AddressInfo, createServer } from 'node:net';
import { join } from 'node:path';

import { StatusCodes } from 'http-status-codes';

import { testDatabaseUrl } from '#test-support/test-database.js';

const BACKEND_FOLDER = join(import.meta.dirname, '../..');

interface RunningServer {
  url: string;
  /** Sends `SIGTERM` and resolves to the exit code. */
  stop(): Promise<number | null>;
}

async function findFreePort(): Promise<number> {
  const probe = createServer().listen(0);
  await once(probe, 'listening');
  const { port } = probe.address() as AddressInfo;
  probe.close();
  await once(probe, 'close');
  return port;
}

async function startServer(): Promise<RunningServer> {
  const port = await findFreePort();
  const server = spawn(process.execPath, ['dist/http-server/server.js'], {
    cwd: BACKEND_FOLDER,
    env: {
      PORT: String(port),
      DATABASE_URL: testDatabaseUrl(),
      JWT_SECRET: 'a-test-secret-of-at-least-32-characters',
    },
  });
  onTestFinished(() => {
    server.kill('SIGKILL');
  });

  await new Promise<void>((resolve, reject) => {
    let output = '';
    server.stderr.on('data', (chunk) => {
      output += chunk;
    });
    server.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('API listening')) resolve();
    });
    server.once('close', () => reject(new Error(`The server did not start:\n${output}`)));
  });

  return {
    url: `http://localhost:${port}`,
    async stop() {
      server.kill('SIGTERM');
      const [exitCode] = await once(server, 'exit');
      return exitCode;
    },
  };
}

beforeAll(() => {
  // Never test an old dist/.
  execFileSync('npm', ['run', 'build', '--silent'], { cwd: BACKEND_FOLDER, stdio: 'inherit' });
});

describe('server', () => {
  it('starts, answers GET /health and shuts down cleanly', async () => {
    const server = await startServer();

    const response = await fetch(`${server.url}/health`);

    expect(response.status).toBe(StatusCodes.OK);
    expect(await server.stop()).toBe(0);
  });
});
