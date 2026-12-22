import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { memoryAdapter } from 'better-auth/adapters/memory';
import request from 'supertest';
import { AuthModule } from '../auth.module.js';
import type { AuthConfig } from '../config/auth.config.js';
import { createBetterAuth } from '../config/better-auth.config.js';
import { Role } from '../../../common/enums/index.js';
import { mountBetterAuth } from '../setup/mount-better-auth.js';

const BASE = 'http://localhost:3000';
const config: AuthConfig = {
  baseURL: BASE,
  secret: 'test-secret-with-more-than-32-characters!!',
  databaseUrl: 'unused',
  trustedOrigins: [BASE],
  jwtIssuer: BASE,
  jwtAudience: BASE,
};
const CREDENTIALS = {
  email: 'operator@ies-a.edu.co',
  password: 'SecurePassword123',
};

describe('AuthController: /auth/login, /auth/refresh, /auth/me, /auth/logout', () => {
  let app: INestApplication;
  const server = () => app.getHttpServer();

  /** Signs in through the Nest route and returns the session cookie. */
  const login = async () => {
    const res = await request(server())
      .post('/auth/login')
      .set('Origin', BASE)
      .send(CREDENTIALS)
      .expect(200);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    return cookies[0].split(';')[0];
  };

  const meWith = async (cookie: string) => {
    const token = await request(server())
      .post('/auth/refresh')
      .set('Cookie', cookie)
      .expect(200);
    return request(server())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token.body.token}`)
      .expect(200);
  };

  beforeAll(async () => {
    const auth = createBetterAuth(
      config,
      memoryAdapter({
        user: [],
        session: [],
        account: [],
        verification: [],
        jwks: [],
        rateLimit: [],
      }),
    );
    const ctx = await auth.$context;
    const user = await ctx.internalAdapter.createUser(
      {
        email: CREDENTIALS.email,
        name: 'Operator A',
        role: Role.IES_OPERATOR,
        iesId: 'ies-a',
      },
      { method: 'admin' },
    );
    await ctx.internalAdapter.linkAccount({
      userId: user.id,
      providerId: 'credential',
      accountId: user.id,
      password: await ctx.password.hash(CREDENTIALS.password),
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule.forRoot({ config, auth })],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false, logger: false });
    mountBetterAuth(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('POST /auth/login with valid credentials returns the session cookie', async () => {
    expect(await login()).toMatch(/session_token=/);
  });

  it('POST /auth/login with a wrong password answers 401', async () => {
    await request(server())
      .post('/auth/login')
      .set('Origin', BASE)
      .send({ ...CREDENTIALS, password: 'other' })
      .expect(401);
  });

  describe('body validation with Zod (loginSchema)', () => {
    const loginWith = (body: object) =>
      request(server()).post('/auth/login').set('Origin', BASE).send(body);

    it('answers 400 for a malformed email', async () => {
      await loginWith({ ...CREDENTIALS, email: 'not-an-email' }).expect(400);
    });

    it('answers 400 without a password', async () => {
      await loginWith({ email: CREDENTIALS.email }).expect(400);
    });

    it('answers 400 for a 129-character password (better-auth limit: 128)', async () => {
      await loginWith({ ...CREDENTIALS, password: 'a'.repeat(129) }).expect(
        400,
      );
    });

    it('ignores a `role` in the body: the role stays the stored one', async () => {
      const res = await loginWith({ ...CREDENTIALS, role: Role.ADMIN }).expect(
        200,
      );
      const cookie = (
        res.headers['set-cookie'] as unknown as string[]
      )[0].split(';')[0];
      const me = await meWith(cookie);
      expect(me.body.role).toBe(Role.IES_OPERATOR);
    });
  });

  it('POST /auth/refresh without a session answers 401', async () => {
    await request(server()).post('/auth/refresh').expect(401);
  });

  it('login → refresh → me returns the user with its stored role', async () => {
    const me = await meWith(await login());
    expect(me.body).toMatchObject({
      email: CREDENTIALS.email,
      role: Role.IES_OPERATOR,
      scope: { type: 'IES', iesId: 'ies-a' },
    });
  });

  it('GET /auth/me without a JWT answers 401', async () => {
    await request(server()).get('/auth/me').expect(401);
  });

  it('POST /auth/logout closes the session: the issued JWT stops working', async () => {
    const cookie = await login();
    const token = await request(server())
      .post('/auth/refresh')
      .set('Cookie', cookie)
      .expect(200);

    const loggedOut = await request(server())
      .post('/auth/logout')
      .set('Origin', BASE)
      .set('Cookie', cookie)
      .expect(204);
    expect(loggedOut.text).toBe('');
    // The cookies that clear the session survive the empty body.
    expect(loggedOut.headers['set-cookie']).toBeDefined();

    await request(server())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token.body.token}`)
      .expect(401);
  });
});
