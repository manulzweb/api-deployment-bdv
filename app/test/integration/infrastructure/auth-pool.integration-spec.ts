// better-auth has its own pool. Node ends the process when a lost connection
// emits an error that nobody listens to, and only a real Postgres loses one.
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AuthModule } from '../../../src/modules/auth/index.js';
import type { BetterAuth } from '../../../src/modules/auth/config/better-auth.config.js';
import {
  AUTH_DATABASE_POOL,
  BETTER_AUTH,
} from '../../../src/modules/auth/constants/auth.tokens.js';
import { runPrismaCli } from '../../helpers/prisma-cli.js';

const APPLICATION = 'auth-pool-test';

describe(
  'better-auth pool on Postgres (integration)',
  { timeout: 30_000 },
  () => {
    let database: StartedTestContainer;
    let admin: pg.Pool;
    let databaseUrl: string;
    let app: INestApplicationContext | undefined;
    let auth: BetterAuth;
    const uncaught = vi.fn();

    const connections = async () => {
      const { rows } = await admin.query<{ pid: number }>(
        'SELECT pid FROM pg_stat_activity WHERE application_name = $1',
        [APPLICATION],
      );
      return rows.map(({ pid }) => pid);
    };
    const cutConnections = () =>
      admin.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
        WHERE application_name = $1`,
        [APPLICATION],
      );
    const countUsers = async () =>
      (await auth.$context).adapter.count({ model: 'user' });

    beforeAll(async () => {
      const password = randomBytes(16).toString('hex');
      database = await new GenericContainer('postgres:16-alpine')
        .withEnvironment({ POSTGRES_PASSWORD: password })
        .withExposedPorts(5432)
        .withWaitStrategy(
          Wait.forLogMessage(
            'database system is ready to accept connections',
            2,
          ),
        )
        .start();
      databaseUrl = `postgres://postgres:${password}@${database.getHost()}:${database.getMappedPort(5432)}/postgres`;
      runPrismaCli(['migrate', 'deploy'], {
        env: { ...process.env, DATABASE_URL: databaseUrl },
      });
      admin = new pg.Pool({
        connectionString: databaseUrl,
        connectionTimeoutMillis: 5_000,
      });
    });

    const startApp = async (): Promise<INestApplicationContext> => {
      const module = await Test.createTestingModule({
        imports: [
          AuthModule.forRoot({
            config: {
              baseURL: 'http://localhost:3000',
              secret: randomBytes(32).toString('hex'),
              databaseUrl: `${databaseUrl}?application_name=${APPLICATION}`,
              trustedOrigins: [],
              jwtIssuer: 'http://localhost:3000',
              jwtAudience: 'http://localhost:3000',
            },
          }),
        ],
      }).compile();
      app = await module.init();
      auth = app.get<BetterAuth>(BETTER_AUTH);
      return app;
    };

    beforeEach(() => {
      uncaught.mockClear();
      process.on('uncaughtException', uncaught);
    });

    afterEach(async () => {
      process.off('uncaughtException', uncaught);
      await app?.close();
      app = undefined;
    });

    afterAll(async () => {
      await admin?.end();
      await database?.stop();
    });

    it('survives the loss of an idle connection and connects again', async () => {
      await startApp();
      await countUsers();
      expect(await connections()).toHaveLength(1);

      await cutConnections();
      await delay(200); // the socket reports the loss on its own

      expect(uncaught).not.toHaveBeenCalled();
      expect(await countUsers()).toBe(0);
    });

    it('survives the loss of a connection in use between two queries', async () => {
      const running = await startApp();
      const client = await running.get<pg.Pool>(AUTH_DATABASE_POOL).connect();
      try {
        await cutConnections();
        await delay(200);

        expect(uncaught).not.toHaveBeenCalled();
        await expect(client.query('SELECT 1')).rejects.toThrow();
      } finally {
        client.release(true);
      }
      expect(await countUsers()).toBe(0);
    });

    it('closes its connections when the application stops', async () => {
      await startApp();
      await countUsers();

      await app?.close();
      app = undefined;

      await vi.waitFor(async () => expect(await connections()).toHaveLength(0));
    });
  },
);
