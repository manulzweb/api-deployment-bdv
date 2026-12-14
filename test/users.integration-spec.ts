// HU-21 rules that only a real Postgres can show: row locks, the unique email
// and LIKE patterns. The in-memory adapter of the e2e tests has none of them.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Role, UserStatus } from '../src/common/enums/index.js';
import { createBetterAuth } from '../src/modules/auth/config/better-auth.config.js';
import type { IesService } from '../src/modules/ies/ies.service.js';
import { BetterAuthUsersDao } from '../src/modules/users/dao/better-auth-users.dao.js';
import { UsersService } from '../src/modules/users/users.service.js';
import { adminUser } from './support/users.js';

/** Enough to hit the race every time without the lock. */
const ROUNDS = 10;

describe('Users on Postgres (integration)', () => {
  let database: StartedTestContainer;
  let pool: pg.Pool;
  let auth: ReturnType<typeof createBetterAuth>;
  let dao: BetterAuthUsersDao;
  let service: UsersService;

  const createAdmin = (email: string, name = 'Admin') =>
    service.create({ email, name, role: Role.ADMIN }, adminUser);
  const actingAs = (id: string) => ({ ...adminUser, id });

  beforeAll(async () => {
    const password = randomBytes(16).toString('hex');
    database = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    const databaseUrl = `postgres://postgres:${password}@${database.getHost()}:${database.getMappedPort(5432)}/postgres`;
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: databaseUrl },
    });

    pool = new pg.Pool({ connectionString: databaseUrl });
    auth = createBetterAuth(
      {
        baseURL: 'http://localhost:3002',
        secret: randomBytes(32).toString('hex'),
        databaseUrl,
        trustedOrigins: [],
        jwtIssuer: 'http://localhost:3002',
        jwtAudience: 'http://localhost:3002',
      },
      pool,
    );
    dao = new BetterAuthUsersDao(auth);
    service = new UsersService(dao, {} as IesService, {
      send: () => Promise.resolve(),
    });
  });

  beforeEach(async () => {
    const { adapter } = await auth.$context;
    await adapter.deleteMany({ model: 'user', where: [] });
  });

  afterAll(async () => {
    await pool?.end();
    await database?.stop();
  });

  it('keeps one active administrator when two changes run at once', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const first = await createAdmin(`first.${round}@example.com`);
      const second = await createAdmin(`second.${round}@example.com`);

      const results = await Promise.allSettled([
        service.deactivate(first.id, actingAs(second.id)),
        service.update(
          second.id,
          { role: Role.SUPERVISOR, reason: 'Demotion' },
          actingAs(first.id),
        ),
      ]);

      expect(
        results.filter(({ status }) => status === 'fulfilled'),
      ).toHaveLength(1);
      expect(results.find(({ status }) => status === 'rejected')).toMatchObject(
        { reason: { status: 409 } },
      );
      await expect(dao.countActiveAdmins('nobody')).resolves.toBe(1);
      const { adapter } = await auth.$context;
      await adapter.deleteMany({ model: 'user', where: [] });
    }
  });

  it('keeps the role when only the name changes', async () => {
    const admin = await createAdmin('rename@example.com');

    await expect(
      service.update(admin.id, { name: 'Renamed', reason: 'Typo' }, adminUser),
    ).resolves.toMatchObject({
      name: 'Renamed',
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
    });
  });

  it('answers 409 to all but one of the requests for the same email', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => createAdmin('same@example.com')),
    );

    const rejected = results.filter(({ status }) => status === 'rejected');
    expect(rejected).toHaveLength(4);
    for (const result of rejected) {
      expect(result).toMatchObject({ reason: { status: 409 } });
    }
  });

  it.each(['%', '_', '\\'])('searches for "%s" as plain text', async (sign) => {
    await createAdmin('plain@example.com', 'Plain');
    await createAdmin('odd@example.com', `Odd ${sign} name`);

    const page = await service.findAll({ page: 1, limit: 10, search: sign });

    expect(page.data.map(({ email }) => email)).toEqual(['odd@example.com']);
  });
});
