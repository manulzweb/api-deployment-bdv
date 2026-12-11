// test/app.integration-spec.ts

import { randomBytes } from 'node:crypto';
import { GenericContainer, Wait } from 'testcontainers';
import { expect, it } from 'vitest';

it('serves the auth contract from the application image', async () => {
  const image = await GenericContainer.fromDockerfile('.').build();
  const container = await image
    .withEnvironment({
      PORT: '3002',
      BETTER_AUTH_URL: 'http://localhost:3002',
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/postgres',
    })
    .withExposedPorts(3002)
    .withWaitStrategy(Wait.forHttp('/api-json', 3002))
    .start();

  try {
    const response = await fetch(
      `http://${container.getHost()}:${container.getMappedPort(3002)}/api-json`,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toHaveProperty([
      'paths',
      '/auth/login',
      'post',
    ]);
  } finally {
    await container.stop();
  }
});
