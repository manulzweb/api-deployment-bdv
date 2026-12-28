// HU-21 rules that only a real Postgres can show: row locks, the unique email
// and LIKE patterns. The in-memory adapter of the e2e tests has none of them.
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Role, UserStatus } from '../../../src/common/enums/index.js';
import { createBetterAuth } from '../../../src/modules/auth/config/better-auth.config.js';
import type { IesService } from '../../../src/modules/ies/ies.service.js';
import { BetterAuthUsersDao } from '../../../src/modules/users/dao/better-auth-users.dao.js';
import { BetterAuthUserSessionsDao } from '../../../src/modules/sessions/dao/better-auth-user-sessions.dao.js';
import { UsersService } from '../../../src/modules/users/users.service.js';
import { adminUser } from '../../helpers/users.js';
import { runPrismaCli } from '../../helpers/prisma-cli.js';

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
    runPrismaCli(['migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: databaseUrl },
    });

    pool = new pg.Pool({ connectionString: databaseUrl });
    auth = createBetterAuth(
      {
        baseURL: 'http://localhost:3000',
        secret: randomBytes(32).toString('hex'),
        databaseUrl,
        trustedOrigins: [],
        jwtIssuer: 'http://localhost:3000',
        jwtAudience: 'http://localhost:3000',
      },
      pool,
    );
    dao = new BetterAuthUsersDao(auth);
    service = new UsersService(dao, {} as IesService, {
      send: () => Promise.resolve(true),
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

  it('lists and closes only the sessions of their owner', async () => {
    const { adapter } = await auth.$context;
    // Inserted directly: better-auth only opens sessions inside a request.
    const open = (userId: string, minutes = 60) => {
      const now = new Date();
      return adapter.create<Record<string, unknown>, { id: string }>({
        model: 'session',
        data: {
          userId,
          token: randomBytes(16).toString('hex'),
          expiresAt: new Date(now.getTime() + minutes * 60_000),
          createdAt: now,
          updatedAt: now,
        },
      });
    };
    const sessions = new BetterAuthUserSessionsDao(auth);
    const page = { page: 1, limit: 20 };
    const owner = await createAdmin('owner@example.com');
    const other = await createAdmin('other@example.com');
    const kept = await open(owner.id);
    const closed = await open(owner.id);
    await open(owner.id, -1);
    const foreign = await open(other.id);

    const listed = await sessions.findActive(owner.id, page);
    expect(listed.total).toBe(2);
    expect(listed.data.map(({ id }) => id).sort()).toEqual(
      [kept.id, closed.id].sort(),
    );
    expect(listed.data[0]).not.toHaveProperty('token');

    expect(await sessions.revoke(owner.id, foreign.id)).toBe(false);
    expect(await sessions.revoke(owner.id, closed.id)).toBe(true);
    expect(await sessions.revokeOthers(owner.id, kept.id)).toBe(1);
    expect((await sessions.findActive(owner.id, page)).total).toBe(1);
    expect((await sessions.findActive(other.id, page)).total).toBe(1);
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

  it('keeps earlier audit ownership when an operator changes IES', async () => {
    const activeIes = { status: 'ACTIVE' };
    const iesService = {
      findOne: () => Promise.resolve(activeIes),
    } as unknown as IesService;
    const scopedService = new UsersService(dao, iesService, {
      send: () => Promise.resolve(true),
    });
    const firstIes = 'audit-ies-first';
    const secondIes = 'audit-ies-second';
    await pool.query(
      `INSERT INTO public.ies (id, name, tax_id, updated_at) VALUES
         ($1, 'Audit IES First', '920000001-1', now()),
         ($2, 'Audit IES Second', '920000002-2', now())`,
      [firstIes, secondIes],
    );
    const operator = await scopedService.create(
      {
        email: 'audit.operator@example.com',
        name: 'Audit Operator',
        role: Role.IES_OPERATOR,
        iesId: firstIes,
      },
      adminUser,
    );
    const auditId = randomBytes(16).toString('hex');

    await pool.query(
      `INSERT INTO public.audit_logs
        (id, user_id, user_role, ies_id, action, entity, entity_id)
       VALUES ($1, $2, $3, $4, 'UPDATE', 'User', $5)`,
      [auditId, operator.id, Role.IES_OPERATOR, firstIes, operator.id],
    );

    await scopedService.update(
      operator.id,
      { iesId: secondIes, reason: 'Reassigned to another IES' },
      adminUser,
    );

    const { rows } = await pool.query<{
      user_id: string;
      ies_id: string;
    }>('SELECT user_id, ies_id FROM public.audit_logs WHERE id = $1', [
      auditId,
    ]);
    expect(rows).toEqual([{ user_id: operator.id, ies_id: firstIes }]);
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
