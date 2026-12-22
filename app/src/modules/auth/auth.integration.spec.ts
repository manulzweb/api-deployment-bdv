import { Controller, Get, Param, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';
import { AuthModule } from './auth.module.js';
import type { AuthConfig } from './config/auth.config.js';
import {
  createBetterAuth,
  type BetterAuth,
} from './config/better-auth.config.js';
import { Permission, Role } from '../../common/enums/index.js';
import { RequirePermission } from '../../common/decorators/require-permission.decorator.js';
import type { AuthUser } from '../../common/decorators/auth-user.js';
import { ScopeService } from './services/scope.service.js';
import { mountBetterAuth } from './setup/mount-better-auth.js';

const BASE = 'http://localhost:3000';
const PASSWORD = 'SecurePassword123';
const config: AuthConfig = {
  baseURL: BASE,
  secret: 'test-secret-with-more-than-32-characters!!',
  databaseUrl: 'unused',
  trustedOrigins: [BASE],
  jwtIssuer: BASE,
  jwtAudience: BASE,
};

const STUDENTS = {
  s1: { id: 's1', iesId: 'ies-a' },
  s2: { id: 's2', iesId: 'ies-b' },
};

/** Test-only controller that stands in for real routes. */
@Controller()
class TestController {
  constructor(private readonly scope: ScopeService) {}

  @Get('profile')
  @Can.Anyone()
  profile(@CurrentUser() user: AuthUser) {
    return { role: user.role, scope: user.scope };
  }

  @Get('audit')
  @RequirePermission(Permission.AUDIT_LOG_VIEW)
  audit() {
    return [];
  }

  @Get('students/:id')
  @RequirePermission(Permission.STUDENTS_MANAGE)
  async student(@Param('id') id: 's1' | 's2', @CurrentUser() user: AuthUser) {
    const student = STUDENTS[id];
    await this.scope.assertStudentAccess(user, student);
    return student;
  }

  @Get('undeclared')
  undeclared() {
    return 'should not be visible';
  }
}

describe('Auth module: signature plus role from the database', () => {
  let app: INestApplication;
  let auth: BetterAuth;
  let userId: string;
  let cookie: string;
  let jwt: string;

  const server = () => app.getHttpServer();
  const base64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString('base64url');
  const decode = (part: string) =>
    JSON.parse(Buffer.from(part, 'base64url').toString());
  const withToken = (path: string, token = jwt) =>
    request(server()).get(path).set('Authorization', `Bearer ${token}`);
  const setRole = async (role: string) => {
    const ctx = await auth.$context;
    await ctx.internalAdapter.updateUser(userId, { role });
  };

  beforeAll(async () => {
    // In-memory database with an operator of IES "ies-a".
    auth = createBetterAuth(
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
        email: 'operator@ies-a.edu.co',
        name: 'Operator A',
        role: Role.IES_OPERATOR,
        iesId: 'ies-a',
      },
      { method: 'admin' },
    );
    userId = user.id;
    await ctx.internalAdapter.linkAccount({
      userId,
      providerId: 'credential',
      accountId: userId,
      password: await ctx.password.hash(PASSWORD),
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule.forRoot({ config, auth })],
      controllers: [TestController],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false, logger: false });
    mountBetterAuth(app);
    await app.init();

    // Real login and JWT, as the frontend does it.
    const login = await request(server())
      .post('/api/auth/sign-in/email')
      .set('Origin', BASE)
      .send({ email: 'operator@ies-a.edu.co', password: PASSWORD })
      .expect(200);
    cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(
      ';',
    )[0];
    const token = await request(server())
      .get('/api/auth/token')
      .set('Cookie', cookie)
      .expect(200);
    jwt = token.body.token;
  });

  afterAll(() => app.close());

  describe('layers 1-2: JWT signature', () => {
    it('valid JWT → 200, with the role read from the database', async () => {
      const res = await withToken('/profile').expect(200);
      expect(res.body.role).toBe(Role.IES_OPERATOR);
      expect(res.body.scope).toEqual({ type: 'IES', iesId: 'ies-a' });
    });

    it('the JWT is EdDSA and only carries sub and sid (no role)', () => {
      const [header, payload] = jwt.split('.').slice(0, 2).map(decode);
      expect(header.alg).toBe('EdDSA');
      expect(payload.sub).toBe(userId);
      expect(typeof payload.sid).toBe('string');
      expect(payload.role).toBeUndefined();
    });

    it('no token, even with x-role: ADMIN → 401', async () => {
      await request(server())
        .get('/profile')
        .set('x-role', 'ADMIN')
        .expect(401);
    });

    it('only the cookie, without a JWT → 401', async () => {
      await request(server()).get('/profile').set('Cookie', cookie).expect(401);
    });

    it('signed with another key and role=ADMIN → 401', async () => {
      const otherKey = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
      const kid = decode(jwt.split('.')[0]).kid;
      const forged = await new SignJWT({ sub: userId, sid: 'x', role: 'ADMIN' })
        .setProtectedHeader({ alg: 'EdDSA', kid })
        .setIssuer(BASE)
        .setAudience(BASE)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(otherKey.privateKey);
      await withToken('/profile', forged).expect(401);
    });

    it('payload changed while keeping the original signature → 401', async () => {
      const [header, payload, signature] = jwt.split('.');
      const changed = base64({ ...decode(payload), role: 'ADMIN' });
      await withToken('/profile', `${header}.${changed}.${signature}`).expect(
        401,
      );
    });

    it('alg none (unsigned) → 401', async () => {
      const unsigned = `${base64({ alg: 'none' })}.${jwt.split('.')[1]}.`;
      await withToken('/profile', unsigned).expect(401);
    });

    it('HS256 with the public key as secret → 401', async () => {
      const jwks = await (
        await auth.handler(new Request(`${BASE}/api/auth/jwks`))
      ).json();
      const secret = new TextEncoder().encode(JSON.stringify(jwks.keys[0]));
      const forged = await new SignJWT({ sub: userId, sid: 'x' })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(BASE)
        .setAudience(BASE)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(secret);
      await withToken('/profile', forged).expect(401);
    });
  });

  describe('layers 5-6: permissions and scope', () => {
    it('operator without AUDIT_LOG_VIEW → 403', async () => {
      await withToken('/audit').expect(403);
    });

    it('route without @RequirePermission or @Can → 403 (deny by default)', async () => {
      await withToken('/undeclared').expect(403);
    });

    it('student of its IES → 200; of another IES → 404', async () => {
      await withToken('/students/s1').expect(200);
      await withToken('/students/s2').expect(404);
    });

    it('/api/auth/update-user is disabled, so nobody changes its role → 404', async () => {
      await request(server())
        .post('/api/auth/update-user')
        .set('Origin', BASE)
        .set('Cookie', cookie)
        .send({ role: 'ADMIN', iesId: 'ies-b' })
        .expect(404);
      const res = await withToken('/profile').expect(200);
      expect(res.body.role).toBe(Role.IES_OPERATOR);
    });
  });

  describe('layers 3-4: role and session are read on every request', () => {
    it('a role change in the database applies at once with the same JWT', async () => {
      await setRole(Role.ADMIN);
      await withToken('/audit').expect(200);
      await setRole(Role.IES_OPERATOR);
      await withToken('/audit').expect(403);
    });

    it('unknown role in the database → 401', async () => {
      await setRole('SUPERUSER');
      await withToken('/profile').expect(401);
      await setRole(Role.IES_OPERATOR);
    });

    it('after logout the JWT stops working before it expires', async () => {
      await request(server())
        .post('/api/auth/sign-out')
        .set('Origin', BASE)
        .set('Cookie', cookie)
        .expect(200);
      await withToken('/profile').expect(401);
    });
  });
});
