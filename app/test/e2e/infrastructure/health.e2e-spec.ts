import { DatabaseProbeDao } from '../../../src/modules/health/dao/database-probe.dao.js';
import { HealthModule } from '../../../src/modules/health/health.module.js';
import { TestApi } from '../../helpers/test-api.js';

it('answers the health check without authentication', async () => {
  const api = await TestApi.start([HealthModule], (builder) => {
    builder.overrideProvider(DatabaseProbeDao).useValue({
      ping: () => Promise.reject(new Error('down')),
    });
  });
  try {
    await api.request().get('/health').expect(200, { status: 'ok' });
    // Alive, but not ready while the database is down.
    await api.request().get('/health/ready').expect(503);
  } finally {
    await api.close();
  }
});
