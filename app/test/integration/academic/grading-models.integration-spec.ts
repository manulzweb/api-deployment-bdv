import { MemoryFileStorage } from '../../fakes/recording-ports.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  IesStatus,
  PeriodStatus,
  Role,
} from '../../../src/common/enums/index.js';
import { PrismaAuditLogger } from '../../../src/database/prisma-audit-logger.js';
import { PrismaTransactionRunner } from '../../../src/database/prisma-transaction-runner.js';
import type { PrismaService } from '../../../src/database/prisma.service.js';
import { PrismaClient } from '../../../src/generated/prisma/client.js';
import { PrismaAcademicPeriodDao } from '../../../src/modules/academic-periods/dao/prisma-academic-period.dao.js';
import { AcademicPeriodsService } from '../../../src/modules/academic-periods/services/academic-periods.service.js';
import { PrismaClosedPeriodDao } from '../../../src/modules/grading-models/dao/prisma-closed-period.dao.js';
import { PrismaGradingModelAssignmentDao } from '../../../src/modules/grading-models/dao/prisma-grading-model-assignment.dao.js';
import { PrismaGradingModelDao } from '../../../src/modules/grading-models/dao/prisma-grading-model.dao.js';
import type { CreateGradingModelDto } from '../../../src/modules/grading-models/dto/create-grading-model.dto.js';
import { AssignedGradingModelAvailability } from '../../../src/modules/grading-models/grading-model-availability.adapter.js';
import { GRADING_MODEL_TEMPLATES } from '../../../src/modules/grading-models/rules/grading-model-templates.js';
import { GradingModelAssignmentsService } from '../../../src/modules/grading-models/services/grading-model-assignments.service.js';
import { GradingModelPublicationService } from '../../../src/modules/grading-models/services/grading-model-publication.service.js';
import { GradingModelsService } from '../../../src/modules/grading-models/services/grading-models.service.js';
import { PrismaIesDao } from '../../../src/modules/ies/dao/prisma-ies.dao.js';
import { IesService } from '../../../src/modules/ies/ies.service.js';
import { runPrismaCli } from '../../helpers/prisma-cli.js';
import { RecordingEventPublisher } from '../../fakes/recording-ports.js';
import { adminUser } from '../../helpers/users.js';

const templateBody = (key: string, code: string): CreateGradingModelDto => {
  const template = GRADING_MODEL_TEMPLATES.find((item) => item.key === key);
  if (!template) throw new Error(`Template ${key} is missing.`);
  return { ...structuredClone(template.body), code };
};

describe('Grading models on Postgres', () => {
  let database: StartedTestContainer;
  let pool: pg.Pool;
  let prisma: PrismaClient;
  let gradingModels: GradingModelsService;
  let publication: GradingModelPublicationService;
  let assignments: GradingModelAssignmentsService;
  let iesService: IesService;
  let periods: AcademicPeriodsService;
  let gradingModelDao: PrismaGradingModelDao;
  const admin = { ...adminUser, id: randomUUID() };

  const createPeriod = (code: string, start: string, end: string) =>
    periods.create(
      {
        code,
        startDate: new Date(`${start}T05:00:00Z`),
        endDate: new Date(`${end}T23:59:59-05:00`),
        gradeDeadline: new Date(
          Date.parse(`${end}T23:59:59-05:00`) + 86_400_000,
        ),
      },
      admin,
    );

  const createPublished = async (key: string, code: string) => {
    const { version } = await gradingModels.create(
      templateBody(key, code),
      admin,
    );
    return (await publication.publish(version.id, admin)).version;
  };

  beforeAll(async () => {
    const password = randomBytes(16).toString('hex');
    database = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    const databaseUrl = `postgresql://postgres:${password}@${database.getHost()}:${database.getMappedPort(5432)}/postgres`;
    runPrismaCli(['migrate', 'deploy'], {
      env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
    });
    pool = new pg.Pool({ connectionString: databaseUrl });
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
    await prisma.$connect();
    await pool.query(
      'INSERT INTO public."user" (id, name, email, role) VALUES ($1, $2, $3, $4)',
      [
        admin.id,
        'Integration Admin',
        `admin-${admin.id}@example.com`,
        Role.ADMIN,
      ],
    );

    const client = prisma as PrismaService;
    const runner = new PrismaTransactionRunner(client);
    const audit = new PrismaAuditLogger(client);
    const scope = {
      assertIesAccess: async () => undefined,
      assertCanConfigureGradingModel: async () => undefined,
    };
    const assignmentDao = new PrismaGradingModelAssignmentDao(client);
    gradingModelDao = new PrismaGradingModelDao(client);
    iesService = new IesService(
      new PrismaIesDao(client),
      runner,
      audit,
      new AssignedGradingModelAvailability(assignmentDao),
      scope as never,
      new MemoryFileStorage(),
    );
    periods = new AcademicPeriodsService(
      new PrismaAcademicPeriodDao(client),
      runner,
      audit,
    );
    gradingModels = new GradingModelsService(gradingModelDao, runner, audit);
    publication = new GradingModelPublicationService(
      gradingModels,
      gradingModelDao,
      runner,
      audit,
    );
    assignments = new GradingModelAssignmentsService(
      assignmentDao,
      gradingModels,
      iesService,
      periods,
      { findReference: async () => null } as never,
      new PrismaClosedPeriodDao(client),
      scope as never,
      runner,
      audit,
      new RecordingEventPublisher(),
    );
  }, 300_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await pool?.end();
    await database?.stop();
  });

  it('allows only one successor under simultaneous revisions', async () => {
    const { version } = await gradingModels.create(
      templateBody('M1', 'COPY_MODEL'),
      admin,
    );
    await publication.publish(version.id, admin);
    const revise = () =>
      gradingModels.revise(
        { sourceVersionId: version.id, reason: 'Next term' },
        admin,
      );
    const results = await Promise.allSettled([revise(), revise()]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const { versions } = await gradingModels.findModel(version.gradingModelId);
    expect(versions).toHaveLength(2);
    expect(versions[1]).toMatchObject({
      version: 2,
      sourceVersionId: version.id,
      status: 'DRAFT',
    });
    expect(versions[1]?.components[0]?.id).not.toBe(version.components[0]?.id);
  });

  it('stores every template and reads it back the same', async () => {
    for (const { key } of GRADING_MODEL_TEMPLATES) {
      const body = templateBody(key, `INT_${key}`);
      const { version } = await gradingModels.create(body, admin);
      const published = await publication.publish(version.id, admin);
      const read = await gradingModels.findVersion(version.id);

      expect(published.version.status).toBe('PUBLISHED');
      expect(read.version).toMatchObject({
        scaleMin: body.scaleMin,
        scaleMax: body.scaleMax,
        passingGrade: body.passingGrade,
        riskThreshold: body.passingGrade,
        cutoffConfig: body.cutoffConfig,
        components: body.components.map((component, index) => ({
          ...component,
          position: index + 1,
        })),
      });
    }
  });

  it('replaces the content of a DRAFT and lets the database freeze the PUBLISHED one', async () => {
    const { version } = await gradingModels.create(
      templateBody('M1', 'INT_DRAFT'),
      admin,
    );
    const six = {
      ...templateBody('M1', 'INT_DRAFT'),
      passingGrade: 3.7,
      riskThreshold: 2,
      components: [20, 20, 15, 15, 15, 15].map((weightPct, index) => ({
        name: `Cutoff ${index + 1}`,
        weightPct,
        required: true,
      })),
    };
    const updated = await gradingModels.updateDraft(version.id, six, admin);
    expect(updated.version.components).toHaveLength(6);
    expect(updated.version.riskThreshold).toBe(six.passingGrade);

    await publication.publish(version.id, admin);
    const rows = await pool.query(
      'SELECT cutoff_count FROM public.cutoff_configs WHERE version_id = $1',
      [version.id],
    );
    expect(rows.rows[0]).toEqual({ cutoff_count: 6 });
    await expect(
      gradingModelDao.replaceContent(version.id, {
        ...updated.version,
        components: updated.version.components.slice(0, 1),
      }),
    ).rejects.toThrow();
  });

  it('puts a version in force, activates the IES and closes the previous one', async () => {
    const ies = await iesService.create(
      { name: 'Integration University', taxId: '900555001-1' },
      admin,
    );
    const first = await createPeriod('INT-2027-1', '2027-01-15', '2027-06-30');
    const second = await createPeriod('INT-2027-2', '2027-07-15', '2027-12-15');
    const v1 = await createPublished('M4', 'INT_FIRST');
    const v2 = await createPublished('AVERAGE', 'INT_SECOND');
    const dto = { programId: null, reason: null };

    const old = await assignments.assign(
      ies.id,
      { ...dto, versionId: v1.id, fromPeriodId: first.id },
      admin,
    );
    await assignments.assign(
      ies.id,
      { ...dto, versionId: v2.id, fromPeriodId: second.id },
      admin,
    );

    const { data } = await assignments.findByIes(
      ies.id,
      { page: 1, limit: 20 },
      admin,
    );
    expect(data.find(({ id }) => id === old.id)?.toPeriodId).toBe(second.id);
    await expect(
      prisma.ies.findUniqueOrThrow({ where: { id: ies.id } }),
    ).resolves.toMatchObject({ status: IesStatus.ACTIVE });
  });

  it('resolves the assigned calendar and isolates the university exception', async () => {
    const ies = await iesService.create(
      { name: 'Calendar University', taxId: '900555005-5' },
      admin,
    );
    const period = await createPeriod('INT-2029-1', '2029-01-15', '2029-06-30');
    const version = await createPublished('M1', 'INT_CALENDAR');
    await assignments.assign(
      ies.id,
      {
        versionId: version.id,
        fromPeriodId: period.id,
        programId: null,
        reason: null,
      },
      admin,
    );
    const common = {
      startDate: period.startDate,
      endDate: period.endDate,
      cutoffOrder: 1,
    };
    const model = {
      ...common,
      modelId: version.gradingModelId,
      endDate: new Date('2029-03-30'),
    };
    const override = {
      ...model,
      iesId: ies.id,
      endDate: new Date('2029-04-01'),
    };
    await periods.update(
      period.id,
      { gradeCutoffWindows: [common, model, override] },
      admin,
    );
    const stored = await periods.findOne(period.id);
    const calendars = await periods.calendars(stored, [ies.id, 'unassigned']);
    expect(calendars.get(ies.id)).toEqual([override]);
    expect(calendars.get('unassigned')).toEqual([common]);
  });

  it('does not start in or cover a period that is closed for the IES', async () => {
    const ies = await iesService.create(
      { name: 'Closed Periods University', taxId: '900555002-2' },
      admin,
    );
    const open = await createPeriod('INT-2028-1', '2028-01-15', '2028-06-30');
    const later = await createPeriod('INT-2028-2', '2028-07-15', '2028-12-15');
    await pool.query(
      `INSERT INTO public.period_ies_configs (id, period_id, ies_id, closed, closed_at, updated_at)
       VALUES ($1, $2, $3, true, now(), now())`,
      [randomUUID(), later.id, ies.id],
    );
    const version = await createPublished('M4', 'INT_CLOSED');
    const dto = { versionId: version.id, programId: null, reason: null };

    await expect(
      assignments.assign(ies.id, { ...dto, fromPeriodId: open.id }, admin),
    ).rejects.toThrow(/INT-2028-2/);

    await prisma.academicPeriod.update({
      where: { id: later.id },
      data: { status: PeriodStatus.CLOSED },
    });
    const other = await iesService.create(
      { name: 'Other University', taxId: '900555003-3' },
      admin,
    );
    await expect(
      assignments.assign(other.id, { ...dto, fromPeriodId: open.id }, admin),
    ).rejects.toThrow(/INT-2028-2/);
  });
});
