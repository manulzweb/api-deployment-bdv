import { randomBytes } from 'node:crypto';
import { GenericContainer, Network, Wait } from 'testcontainers';
import { expect, it } from 'vitest';

it('serves the API from the production image', async () => {
  const image = await GenericContainer.fromDockerfile('.').build();
  await using network = await new Network().start();
  const password = randomBytes(16).toString('hex');
  await using database = await new GenericContainer('postgres:16-alpine')
    .withNetwork(network)
    .withEnvironment({ POSTGRES_PASSWORD: password })
    .withWaitStrategy(
      Wait.forLogMessage('database system is ready to accept connections', 2),
    )
    .start();

  await using app = await image
    .withNetwork(network)
    .withEnvironment({
      PORT: '3002',
      BETTER_AUTH_URL: 'http://localhost:3002',
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: `postgres://postgres:${password}@${database.getIpAddress(network.getName())}:5432/postgres`,
      TRUSTED_ORIGINS: 'http://localhost:5173',
      // Production requires a mail server; nothing is sent in this test.
      SMTP_HOST: 'smtp.example.invalid',
    })
    .withExposedPorts(3002)
    .withWaitStrategy(Wait.forHttp('/api/v1/auth/me', 3002).forStatusCode(401))
    .start();

  const baseUrl = `http://${app.getHost()}:${app.getMappedPort(3002)}`;
  expect((await fetch(`${baseUrl}/api/v1/auth/me`)).status).toBe(401);
  // Swagger must stay disabled in production.
  expect((await fetch(`${baseUrl}/api/docs`)).status).toBe(404);
});
