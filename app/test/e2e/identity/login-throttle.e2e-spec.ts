import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Role } from '../../../src/common/enums/index.js';
import { TestApi } from '../../helpers/test-api.js';

const PASSWORD = 'ClaveSegura123';

describe('Sign-in protection (e2e)', () => {
  let api: TestApi;

  beforeEach(async () => {
    api = await TestApi.start([]);
    await api.createUser('a@example.com', Role.ADMIN);
  });

  afterEach(() => api.close());

  const native = (email: string, password: string, forwarded: string) =>
    api
      .request()
      .post('/api/auth/sign-in/email')
      .set('Origin', 'http://localhost:3000')
      .set('X-Forwarded-For', forwarded)
      .set('X-Client-IP', forwarded)
      .send({ email, password });

  it('blocks the fourth attempt after three failures, on every route', async () => {
    await api.logIn('a@example.com', 'wrong-password').expect(401);
    await native('A@Example.com', 'wrong-password', '10.0.0.1').expect(401);
    await native('a@example.com', 'wrong-password', '10.0.0.2').expect(401);

    const blocked = await api.logIn('a@example.com', PASSWORD).expect(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    await native('a@example.com', PASSWORD, '10.0.0.3').expect(429);
  });

  it('does not count successful sign-ins and clears the failures', async () => {
    await api.logIn('a@example.com', 'wrong-password').expect(401);
    await api.logIn('a@example.com', 'wrong-password').expect(401);
    for (let i = 0; i < 6; i += 1) {
      await api.logIn('a@example.com', PASSWORD).expect(200);
    }
  });

  it('accepts only a JSON body', async () => {
    await api
      .request()
      .post('/api/v1/auth/login')
      .type('form')
      .send({ email: 'a@example.com', password: PASSWORD })
      .expect(415);
  });

  it('does not let an account change itself', async () => {
    const login = await api.logIn('a@example.com', PASSWORD).expect(200);
    await api
      .request()
      .post('/api/auth/update-user')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', login.headers['set-cookie'] ?? '')
      .send({ name: 'Someone else' })
      .expect(404);
  });
});
