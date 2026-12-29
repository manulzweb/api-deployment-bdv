import { afterEach, describe, it, vi } from 'vitest';
import { RateLimitModule } from '../../../src/config/throttle.js';
import { Role } from '../../../src/common/enums/index.js';
import { TestApi } from '../../helpers/test-api.js';

describe('rate limiting behind a shared proxy', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { hops: 0, remaining: '98' },
    { hops: 1, remaining: '99' },
  ])(
    'uses only trusted forwarding hops on public routes ($hops)',
    async ({ hops, remaining }) => {
      const api = await TestApi.start([RateLimitModule], undefined, hops);
      try {
        vi.useFakeTimers({ toFake: ['Date'] });
        const login = (ip: string) =>
          api.anonymous().post('/auth/login', {}).set('X-Forwarded-For', ip);
        await login('192.0.2.1')
          .expect(400)
          .expect('X-RateLimit-Remaining', '99');
        await login('192.0.2.2')
          .expect(400)
          .expect('X-RateLimit-Remaining', remaining);
      } finally {
        await api.close();
      }
    },
  );

  it('separates accounts, rejects request 121 and restores the quota after one minute', async () => {
    const api = await TestApi.start([RateLimitModule]);
    try {
      const first = await api.signInAs(Role.ADMIN);
      const second = await api.signInAs(Role.ADMIN);
      vi.useFakeTimers({ toFake: ['Date'] });
      for (let i = 0; i < 120; i++) {
        await first.get('/auth/me').expect(200);
      }
      await first.get('/auth/me').expect(429);
      await second
        .get('/auth/me')
        .expect(200)
        .expect('X-RateLimit-Remaining', '119');
      vi.advanceTimersByTime(60_001);
      await first.get('/auth/me').expect(200);
    } finally {
      await api.close();
    }
  });
});
