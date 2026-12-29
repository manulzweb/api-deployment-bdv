import { MemoryFileStorage } from '../../fakes/recording-ports.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../src/generated/prisma/client.js';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  IesStatus,
  PeriodStatus,
  Role,
} from '../../../src/common/enums/index.js';
import { PrismaAuditLogger } from '../../../src/database/prisma-audit-logger.js';
import { PrismaTransactionRunner } from '../../../src/database/prisma-transaction-runner.js';
import type { PrismaService } from '../../../src/database/prisma.service.js';
import { PrismaAcademicPeriodDao } from '../../../src/modules/academic-periods/dao/prisma-academic-period.dao.js';
import { PrismaPeriodIesConfigDao } from '../../../src/modules/academic-periods/dao/prisma-period-ies-config.dao.js';
import { AcademicPeriodsService } from '../../../src/modules/academic-periods/services/academic-periods.service.js';
import { PrismaIesDao } from '../../../src/modules/ies/dao/prisma-ies.dao.js';
import { IesService } from '../../../src/modules/ies/ies.service.js';
import { runPrismaCli } from '../../helpers/prisma-cli.js';
import { adminUser } from '../../helpers/users.js';

const prismaAdapter = (pool: pg.Pool) =>
  new PrismaClient({ adapter: new PrismaPg(pool) });

describe('IES and academic periods on Postgres', () => {
  let database: StartedTestContainer;
  let pool: pg.Pool;
  let prisma: PrismaClient;
  let iesDao: PrismaIesDao;
  let periodDao: PrismaAcademicPeriodDao;
  let configDao: PrismaPeriodIesConfigDao;
  let iesService: IesService;
  let periodsService: AcademicPeriodsService;
  let databaseUrl: string;
  const actorId = randomUUID();

  beforeAll(async () => {
    const password = randomBytes(16).toString('hex');
    database = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    databaseUrl = `postgresql://postgres:${password}@${database.getHost()}:${database.getMappedPort(5432)}/postgres`;
    runPrismaCli(['migrate', 'deploy'], {
      env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
    });
    pool = new pg.Pool({ connectionString: databaseUrl });
    prisma = prismaAdapter(pool);
    await prisma.$connect();
    await pool.query(
      'INSERT INTO public."user" (id, name, email, role) VALUES ($1, $2, $3, $4)',
      [
        actorId,
        'Integration Admin',
        `admin-${actorId}@example.com`,
        Role.ADMIN,
      ],
    );
    iesDao = new PrismaIesDao(prisma as PrismaService);
    periodDao = new PrismaAcademicPeriodDao(prisma as PrismaService);
    configDao = new PrismaPeriodIesConfigDao(prisma as PrismaService);
    const runner = new PrismaTransactionRunner(prisma as PrismaService);
    const audit = new PrismaAuditLogger(prisma as PrismaService);
    iesService = new IesService(
      iesDao,
      runner,
      audit,
      { hasPublishedModel: async () => true },
      {} as never,
      new MemoryFileStorage(),
    );
    periodsService = new AcademicPeriodsService(periodDao, runner, audit);
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await pool?.end();
    await database?.stop();
  });

  it('persists an IES across Prisma client restart and rejects duplicate NITs ignoring case', async () => {
    const created = await iesService.create(
      { name: 'Universidad Persistente', taxId: '900000001-aB' },
      { ...adminUser, id: actorId },
    );
    await prisma.$disconnect();
    await pool.end();
    pool = new pg.Pool({ connectionString: databaseUrl });
    prisma = prismaAdapter(pool);
    await prisma.$connect();
    iesDao = new PrismaIesDao(prisma as PrismaService);
    periodDao = new PrismaAcademicPeriodDao(prisma as PrismaService);
    configDao = new PrismaPeriodIesConfigDao(prisma as PrismaService);
    const runner = new PrismaTransactionRunner(prisma as PrismaService);
    const audit = new PrismaAuditLogger(prisma as PrismaService);
    iesService = new IesService(
      iesDao,
      runner,
      audit,
      { hasPublishedModel: async () => true },
      {} as never,
      new MemoryFileStorage(),
    );
    periodsService = new AcademicPeriodsService(periodDao, runner, audit);
    const found = await iesDao.findById(created.id);
    expect(found).toMatchObject({ id: created.id, status: IesStatus.DRAFT });
    await expect(
      iesService.create(
        { name: 'Duplicada', taxId: '900000001-Ab' },
        { ...adminUser, id: actorId },
      ),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('writes actor and old/new audit values for create, update, and status change', async () => {
    const created = await iesService.create(
      { name: 'Audited Institution', taxId: randomUUID().slice(0, 18) },
      { ...adminUser, id: actorId },
    );
    const updated = await iesService.update(
      created.id,
      { name: 'Renamed Institution' },
      { ...adminUser, id: actorId },
    );
    await iesService.update(
      created.id,
      { status: IesStatus.ACTIVE },
      { ...adminUser, id: actorId },
    );
    const rows = await pool.query(
      'SELECT user_id, user_role, action, old_value, new_value FROM public.audit_logs WHERE entity_id = $1 ORDER BY created_at, id',
      [created.id],
    );
    expect(rows.rows).toHaveLength(3);
    expect(
      rows.rows.map((row) => [row.user_id, row.user_role, row.action]),
    ).toEqual([
      [actorId, Role.ADMIN, 'CREATE'],
      [actorId, Role.ADMIN, 'UPDATE'],
      [actorId, Role.ADMIN, 'STATUS_CHANGE'],
    ]);
    expect(rows.rows[1]?.old_value).toMatchObject({ name: created.name });
    expect(rows.rows[1]?.new_value).toMatchObject({ name: updated.name });
    expect(rows.rows[2]?.old_value).toMatchObject({ status: IesStatus.DRAFT });
    expect(rows.rows[2]?.new_value).toMatchObject({ status: IesStatus.ACTIVE });
  });

  it('rolls back the IES when its audit insert fails', async () => {
    await pool.query(
      `CREATE FUNCTION public.fail_audit_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit unavailable'; END; $$`,
    );
    await pool.query(
      'CREATE TRIGGER fail_audit_insert BEFORE INSERT ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.fail_audit_insert()',
    );
    const taxId = randomUUID();
    try {
      await expect(
        iesService.create(
          { name: 'Must Roll Back', taxId },
          { ...adminUser, id: actorId },
        ),
      ).rejects.toThrow();
    } finally {
      await pool.query('DROP TRIGGER fail_audit_insert ON public.audit_logs');
      await pool.query('DROP FUNCTION public.fail_audit_insert()');
    }
    await expect(iesDao.findByNit(taxId)).resolves.toBeNull();
  });

  it('creates and updates an IES period config and persists academic periods', async () => {
    const ies = await iesService.create(
      { name: 'Config Institution', taxId: randomUUID().slice(0, 18) },
      { ...adminUser, id: actorId },
    );
    const startDate = new Date('2028-01-01T05:00:00Z');
    const endDate = new Date('2028-06-30T04:59:59Z');
    const period = await periodsService.create(
      {
        code: `2028-${randomUUID().slice(0, 4)}`,
        startDate,
        endDate,
        gradeDeadline: new Date('2028-07-02T04:59:59Z'),
        gradeCutoffWindows: [{ cutoffOrder: 1, startDate, endDate }],
        selfReportWindows: [],
      },
      { ...adminUser, id: actorId },
    );
    expect(period.status).toBe(PeriodStatus.SCHEDULED);
    const first = await configDao.upsert(
      { periodId: period.id, iesId: ies.id },
      { extensionReason: 'Review' },
    );
    const second = await configDao.upsert(
      { periodId: period.id, iesId: ies.id },
      { closed: true, closedAt: new Date() },
    );
    expect(second).toMatchObject({
      id: first.id,
      extensionReason: 'Review',
      closed: true,
    });
  });

  it('stores a closure request with its requester and rejects half of one', async () => {
    const {
      data: [period],
    } = await periodDao.findAll({}, { page: 1, limit: 1 });
    const ies = await iesDao.create({
      name: 'Closure Institution',
      taxId: randomUUID().slice(0, 18),
      contactInfo: null,
      status: IesStatus.DRAFT,
    });
    const key = { periodId: period?.id ?? '', iesId: ies.id };

    await expect(
      configDao.upsert(key, {
        closureRequestedAt: new Date(),
        closureRequestedById: actorId,
        closureRequestReason: 'Done',
      }),
    ).resolves.toMatchObject({ closureRequestedById: actorId, closed: false });
    const pending = await configDao.findByPeriod(
      { periodId: key.periodId, pendingClosure: true },
      { page: 1, limit: 20 },
    );
    expect(pending.data.map(({ iesId }) => iesId)).toContain(ies.id);
    const settled = await configDao.findByPeriod(
      { periodId: key.periodId, pendingClosure: false },
      { page: 1, limit: 20 },
    );
    expect(settled.data.map(({ iesId }) => iesId)).not.toContain(ies.id);
    await expect(
      configDao.upsert(key, { closureRequestedAt: null }),
    ).rejects.toThrow('closure_request_pair_check');
  });
});
