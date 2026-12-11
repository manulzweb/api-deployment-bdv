// test/app.integration-spec.ts

import { randomBytes } from 'node:crypto';
import { GenericContainer, Wait } from 'testcontainers';
import { expect, it } from 'vitest';

it('serves the API from the production image', async () => {
  const image = await GenericContainer.fromDockerfile('.').build();
  const container = await image
    .withEnvironment({
      PORT: '3002',
      BETTER_AUTH_URL: 'http://localhost:3002',
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/postgres',
      TRUSTED_ORIGINS: 'http://localhost:5173',
    })
    .withExposedPorts(3002)
    .withWaitStrategy(Wait.forHttp('/auth/me', 3002).forStatusCode(401))
    .start();

  try {
    const baseUrl = `http://${container.getHost()}:${container.getMappedPort(3002)}`;

    expect((await fetch(`${baseUrl}/auth/me`)).status).toBe(401);
    // Swagger must stay disabled in production.
    expect((await fetch(`${baseUrl}/api/docs`)).status).toBe(404);
  } finally {
    await container.stop();
  }
});
