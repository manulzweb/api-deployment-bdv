// test/app.integration-spec.ts

import { randomBytes } from 'node:crypto';
import { GenericContainer, Network, Wait } from 'testcontainers';
import { expect, it } from 'vitest';

it('starts the application image and serves the password reset contract', async () => {
  const image = await GenericContainer.fromDockerfile('.').build();
  await using network = await new Network().start();
  const password = randomBytes(16).toString('hex');
  await using database = await new GenericContainer('postgres:16-alpine')
    .withNetwork(network)
    .withNetworkAliases('postgres')
    .withEnvironment({ POSTGRES_PASSWORD: password })
    .withWaitStrategy(
      Wait.forLogMessage('database system is ready to accept connections', 2),
    )
    .start();

  await using app = await image
    .withNetwork(network)
    .withEnvironment({
      PORT: '3002',
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: `postgres://postgres:${password}@${database.getIpAddress(network.getName())}:5432/postgres`,
    })
    .withExposedPorts(3002)
    .withWaitStrategy(Wait.forHttp('/api/docs-json', 3002))
    .start();

  const response = await fetch(
    `http://${app.getHost()}:${app.getMappedPort(3002)}/api/docs-json`,
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toHaveProperty([
    'paths',
    '/api/auth/request-password-reset',
    'post',
  ]);
});
