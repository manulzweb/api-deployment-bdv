import { Role } from '../../src/common/enums/index.js';
import type { ModuleMetadata } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { configureApp } from '../../src/app.setup.js';
import type { AuthConfig } from '../../src/modules/auth/config/auth.config.js';
import { createBetterAuth } from '../../src/modules/auth/config/better-auth.config.js';
import { PasswordResetHooks } from '../../src/modules/auth/config/password-reset-hooks.js';
import { AuthModule, mountBetterAuth } from '../../src/modules/auth/index.js';
import { AuditLogger } from '../../src/common/ports/audit-logger.js';
import { TransactionRunner } from '../../src/common/ports/transaction-runner.js';
import { IesDao } from '../../src/modules/ies/dao/ies.dao.js';
import { LocalFileStorage } from '../../src/modules/storage/local-file-storage.js';
import { UsersDao } from '../../src/modules/users/dao/users.dao.js';
import { BetterAuthMemoryUsersDao } from '../fakes/better-auth-memory-users.dao.js';
import { MemoryFileStorage } from '../fakes/recording-ports.js';
import { AcademicPeriodDao } from '../../src/modules/academic-periods/dao/academic-period.dao.js';
import { PeriodIesConfigDao } from '../../src/modules/academic-periods/dao/period-ies-config.dao.js';
import {
  InMemoryAcademicPeriodDao,
  InMemoryIesDao,
  InMemoryPeriodIesConfigDao,
  InMemoryTransactionRunner,
  InMemoryAuditTransactionModule,
  NoopAuditLogger,
} from '../fakes/in-memory-ies-periods.js';

const BASE_URL = 'http://localhost:3000';
const PASSWORD = 'ClaveSegura123';

const baseConfig: AuthConfig = {
  baseURL: BASE_URL,
  secret: randomBytes(32).toString('hex'),
  databaseUrl: 'unused',
  trustedOrigins: [BASE_URL],
  jwtIssuer: BASE_URL,
  jwtAudience: BASE_URL,
};

export interface ApiSession {
  get(path: string): request.Test;
  post(path: string, body?: object): request.Test;
  patch(path: string, body?: object): request.Test;
}

/** Feature modules running behind the real authentication, without a database. */
export class TestApi {
  private constructor(
    private readonly app: NestExpressApplication,
    private readonly auth: ReturnType<typeof createBetterAuth>,
  ) {}

  static async start(
    imports: NonNullable<ModuleMetadata['imports']>,
    configureTestingModule?: (builder: TestingModuleBuilder) => void,
    proxyHops = 0,
    captcha?: AuthConfig['captcha'],
  ): Promise<TestApi> {
    const config: AuthConfig = { ...baseConfig, captcha };
    const passwordResetHooks = new PasswordResetHooks();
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
      passwordResetHooks,
    );
    const builder = Test.createTestingModule({
      imports: [
        AuthModule.forRoot({ config, auth, passwordResetHooks }),
        InMemoryAuditTransactionModule,
        ...imports,
      ],
    })
      .overrideProvider(UsersDao)
      .useClass(BetterAuthMemoryUsersDao)
      .overrideProvider(IesDao)
      .useClass(InMemoryIesDao)
      .overrideProvider(AcademicPeriodDao)
      .useClass(InMemoryAcademicPeriodDao)
      .overrideProvider(PeriodIesConfigDao)
      .useClass(InMemoryPeriodIesConfigDao)
      .overrideProvider(TransactionRunner)
      .useClass(InMemoryTransactionRunner)
      .overrideProvider(AuditLogger)
      .useClass(NoopAuditLogger)
      // No test writes to disk: the files stay in memory.
      .overrideProvider(LocalFileStorage)
      .useValue(new MemoryFileStorage());
    configureTestingModule?.(builder);
    const moduleRef = await builder.compile();
    const app = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      logger: false,
    });
    mountBetterAuth(app);
    configureApp(app, proxyHops);
    await app.init();
    return new TestApi(app, auth);
  }

  /** Session without a token. */
  anonymous(): ApiSession {
    return this.createSession();
  }

  /** Creates a user with `role` and signs it in through the public routes. */
  async signInAs(
    role: Role,
    iesId?: string,
    studentId?: string,
  ): Promise<ApiSession> {
    const email = `${randomBytes(6).toString('hex')}@example.com`;
    await this.createUser(email, role, iesId, PASSWORD, studentId);
    return this.signIn(email);
  }

  /** Creates a STUDENT linked to the beneficiary `studentId` and signs it in. */
  async signInAsStudent(
    studentId: string,
    iesId?: string,
  ): Promise<ApiSession> {
    return this.signInAs(Role.STUDENT, iesId, studentId);
  }

  /** Creates a user that signs in with `password`. */
  async createUser(
    email: string,
    role: Role,
    iesId?: string,
    password = PASSWORD,
    studentId?: string,
  ): Promise<void> {
    const context = await this.auth.$context;
    const user = await context.internalAdapter.createUser(
      { email, name: role, role, iesId, studentId },
      { method: 'admin' },
    );
    await context.internalAdapter.linkAccount({
      userId: user.id,
      providerId: 'credential',
      accountId: user.id,
      password: await context.password.hash(password),
    });
  }

  /** Signs in through the public routes and returns a session with its JWT. */
  async signIn(email: string, password = PASSWORD): Promise<ApiSession> {
    const login = await this.logIn(email, password).expect(200);
    const refresh = await request(this.app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', login.headers['set-cookie'])
      .expect(200);
    return this.createSession((refresh.body as { token: string }).token);
  }

  /** `POST /auth/login`, unchecked: the response carries the session cookie. */
  logIn(email: string, password = PASSWORD): request.Test {
    return request(this.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', BASE_URL)
      .send({ email, password });
  }

  /** Sends a request outside the versioned API, such as `/auth/*`. */
  request(): ReturnType<typeof request> {
    return request(this.app.getHttpServer());
  }

  close(): Promise<void> {
    return this.app.close();
  }

  private createSession(token?: string): ApiSession {
    const send = (method: 'get' | 'post' | 'patch', path: string) => {
      const test = request(this.app.getHttpServer())[method](`/api/v1${path}`);
      return token ? test.set('Authorization', `Bearer ${token}`) : test;
    };
    return {
      get: (path) => send('get', path),
      post: (path, body) => send('post', path).send(body),
      patch: (path, body) => send('patch', path).send(body),
    };
  }
}
