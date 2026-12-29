import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { GenericContainer, Network, Wait } from 'testcontainers';
import { afterAll, expect, it } from 'vitest';

const IMAGE = `bdv-api-test:${randomBytes(4).toString('hex')}`;
const docker = (...args: string[]) => promisify(execFile)('docker', args);

afterAll(() => docker('image', 'rm', '--force', IMAGE));

it('serves the API from the production image', async () => {
  // The Dockerfile uses cache mounts, which need BuildKit. The CLI uses it by
  // default; the build of Testcontainers does not, and hangs when asked to.
  await docker('build', '--tag', IMAGE, '.');
  await using network = await new Network().start();
  const password = randomBytes(16).toString('hex');
  await using database = await new GenericContainer('postgres:16-alpine')
    .withNetwork(network)
    .withEnvironment({ POSTGRES_PASSWORD: password })
    .withWaitStrategy(
      Wait.forLogMessage('database system is ready to accept connections', 2),
    )
    .start();

  await using app = await new GenericContainer(IMAGE)
    .withNetwork(network)
    .withEnvironment({
      PORT: '3000',
      BETTER_AUTH_URL: 'http://localhost:3000',
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: `postgres://postgres:${password}@${database.getIpAddress(network.getName())}:5432/postgres`,
      TRUSTED_ORIGINS: 'http://localhost:5173',
      FRONTEND_URL: 'http://localhost:5173',
      // Production requires a mail server; nothing is sent in this test.
      SMTP_HOST: 'smtp.example.invalid',
    })
    .withExposedPorts(3000)
    .withWaitStrategy(Wait.forHttp('/api/v1/auth/me', 3000).forStatusCode(401))
    .start();

  const baseUrl = `http://${app.getHost()}:${app.getMappedPort(3000)}`;
  expect((await fetch(`${baseUrl}/api/v1/auth/me`)).status).toBe(401);
  // Swagger must stay disabled in production.
  expect((await fetch(`${baseUrl}/api/docs`)).status).toBe(404);
});
