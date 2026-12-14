import { HealthModule } from '../src/modules/health/health.module.js';
import { TestApi } from './support/test-api.js';

it('answers the health check without authentication', async () => {
  const api = await TestApi.start([HealthModule]);
  try {
    await api.request().get('/health').expect(200, { status: 'ok' });
  } finally {
    await api.close();
  }
});
