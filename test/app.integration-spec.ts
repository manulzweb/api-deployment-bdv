// test/app.integration-spec.ts

import { GenericContainer, Wait } from 'testcontainers';
import { expect, it } from 'vitest';

it('serves the versioned API from the application image', async () => {
  const image = await GenericContainer.fromDockerfile('.').build();
  const container = await image
    .withEnvironment({
      PORT: '3002',
      COOKIE_SECRET: 'local-integration-test-cookie-secret',
    })
    .withExposedPorts(3002)
    .withWaitStrategy(Wait.forHttp('/api/v1', 3002))
    .start();

  try {
    const response = await fetch(
      `http://${container.getHost()}:${container.getMappedPort(3002)}/api/v1`,
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('Hello World!');

    const beneficiaries = await fetch(
      `http://${container.getHost()}:${container.getMappedPort(3002)}/beneficiaries`,
    );
    expect(beneficiaries.status).toBe(501);
  } finally {
    await container.stop();
  }
});
