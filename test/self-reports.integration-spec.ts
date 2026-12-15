import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { INestApplicationContext } from '@nestjs/common';
import {
  ConflictException,
  Global,
  Module,
  NotFoundException,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthorizationModule } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import {
  GenericContainer,
  type StartedTestContainer,
  Wait,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BeneficiaryStatus, PeriodStatus } from '../src/common/enums/index.js';
import { AccessPolicy } from '../src/common/guards/access.policy.js';
import { EventSubscriber } from '../src/common/ports/event-subscriber.js';
import { TenantTransactionRunner } from '../src/common/ports/tenant-transaction-runner.js';
import { PrismaModule } from '../src/database/prisma.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { ScopeService } from '../src/modules/auth/index.js';
import { AuditModule } from '../src/modules/audit/audit.module.js';
import { BETTER_AUTH } from '../src/modules/auth/constants/auth.tokens.js';
import { MailService } from '../src/modules/mail/mail.service.js';
import type { PrismaSelfReportFormDao } from '../src/modules/self-reports/dao/prisma-self-report-form.dao.js';
import type { PrismaSelfReportDao } from '../src/modules/self-reports/dao/prisma-self-report.dao.js';
import { InvalidSelfReportFormError } from '../src/modules/self-reports/dao/self-report-form.dao.js';
import {
  DuplicateSelfReportError,
  SelfReportDao,
  UnreadableSelfReportError,
} from '../src/modules/self-reports/dao/self-report.dao.js';
import { SelfReportFormDao } from '../src/modules/self-reports/dao/self-report-form.dao.js';
import {
  SELF_REPORT_SUBMITTED_EVENT,
  type NewSelfReport,
} from '../src/modules/self-reports/self-reports.types.js';
import { SelfReportQueryService } from '../src/modules/self-reports/services/self-report-query.service.js';
import { SelfReportsService } from '../src/modules/self-reports/services/self-reports.service.js';
import { SelfReportsModule } from '../src/modules/self-reports/self-reports.module.js';
import { SelfReportTrendCalculator } from '../src/modules/self-reports/trend-calculator.js';
import {
  studentUser,
  syntheticAnswers,
  syntheticForm,
} from './fixtures/self-reports.js';
import { FakeSelfReportTrendCalculator } from './support/self-report-fakes.js';
import { adminUser, operatorOf } from './support/users.js';

// Every row below is SYNTHETIC: fictitious IES, beneficiaries and answers.
const ROOT = resolve(import.meta.dirname, '..');
const PRISMA_CLI = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);

const IES_A = 'ies-self-reports-a';
const IES_B = 'ies-self-reports-b';
const SCHEMA_A = 'ies_test_self_reports_a';
const SCHEMA_B = 'ies_test_self_reports_b';
const PROGRAM_A = 'program-self-reports-a';
const PROGRAM_B = 'program-self-reports-b';
const PERIOD = 'period-self-reports';
const FORM_V1 = 'form-self-reports-v1';
const FORM_V2 = 'form-self-reports-v2';

/** Windows of the synthetic period; tests pass a fixed `now` inside them. */
const MARCH = {
  start: '2027-03-01T05:00:00.000Z',
  end: '2027-03-16T04:59:59.999Z',
};
const JUNE = {
  start: '2027-06-01T05:00:00.000Z',
  end: '2027-06-16T04:59:59.999Z',
};
const MARCH_NOW = new Date('2027-03-10T15:00:00.000Z');
const JUNE_NOW = new Date('2027-06-10T15:00:00.000Z');

/**
 * Stand-ins for the global providers that AuthModule and MailModule give the
 * application. HU-06 needs them only to create student accounts, which these
 * tests never do; the scope service and its policy are the real ones.
 */
@Global()
@Module({
  providers: [
    AccessPolicy,
    ScopeService,
    { provide: BETTER_AUTH, useValue: {} },
    { provide: MailService, useValue: {} },
  ],
  exports: [ScopeService, BETTER_AUTH, MailService],
})
class GlobalStandInsModule {}

let container: StartedTestContainer;
let databaseUrl: string;
let db: pg.Pool;
let app: INestApplicationContext;
let prisma: PrismaService;
let transactions: TenantTransactionRunner;
let reports: PrismaSelfReportDao;
let forms: PrismaSelfReportFormDao;
// TEST DOUBLE: a fixed trend, not the official formula (still undefined).
const trends = new FakeSelfReportTrendCalculator();

/** Synthetic beneficiaries: [id, schema, program, document, status]. */
const BENEFICIARIES = [
  ['ben-a1', SCHEMA_A, PROGRAM_A, 'SR-INT-A1', BeneficiaryStatus.ACTIVE],
  ['ben-a2', SCHEMA_A, PROGRAM_A, 'SR-INT-A2', BeneficiaryStatus.ACTIVE],
  ['ben-a3', SCHEMA_A, PROGRAM_A, 'SR-INT-A3', BeneficiaryStatus.SUSPENDED],
  ['ben-b1', SCHEMA_B, PROGRAM_B, 'SR-INT-B1', BeneficiaryStatus.ACTIVE],
] as const;

function run(args: string[]): void {
  execFileSync(process.execPath, args, {
    cwd: ROOT,
    stdio: 'pipe',
    env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
  });
}

/** Plain objects: Prisma's JSON input type has an index signature. */
const storedQuestions = () =>
  syntheticForm().questions.map((question) => ({ ...question }));

const newReport = (overrides: Partial<NewSelfReport> = {}): NewSelfReport => ({
  iesId: IES_A,
  beneficiaryId: 'ben-a1',
  periodId: PERIOD,
  windowName: 'March',
  formId: FORM_V1,
  answers: syntheticAnswers(),
  trend: 'NEUTRAL',
  submittedAt: MARCH_NOW,
  ...overrides,
});

async function seedDatabase(): Promise<void> {
  await db.query(
    `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at) VALUES
       ($1, 'Self-reports A', '920000001-1', $3, now()),
       ($2, 'Self-reports B', '920000002-2', $4, now())`,
    [IES_A, IES_B, SCHEMA_A, SCHEMA_B],
  );
  await db.query(
    `INSERT INTO public.programs
       (id, ies_id, name, duration_semesters, schedule, updated_at) VALUES
       ($1, $3, 'Program A', 10, 'DAY', now()),
       ($2, $4, 'Program B', 10, 'DAY', now())`,
    [PROGRAM_A, PROGRAM_B, IES_A, IES_B],
  );
  // The tenant schemas and the consolidated views of public.
  run(['scripts/migrate-tenants.ts']);

  await db.query(
    `INSERT INTO public.academic_periods
       (id, code, start_date, end_date, grade_deadline, self_report_windows, status, updated_at)
     VALUES ($1, 'SR-INT-2027-1', '2027-01-20T05:00Z', '2027-07-15T04:59Z',
             '2027-07-01T04:59Z', $2, $3, now())`,
    [
      PERIOD,
      JSON.stringify([
        { name: 'March', startDate: MARCH.start, endDate: MARCH.end },
        { name: 'June', startDate: JUNE.start, endDate: JUNE.end },
      ]),
      PeriodStatus.OPEN,
    ],
  );
  await prisma.selfReportForm.create({
    data: { id: FORM_V1, version: 1, questions: storedQuestions() },
  });

  // The trigger of each table fills public.beneficiary_index, which HU-06 reads.
  for (const [id, schema, programId, document, status] of BENEFICIARIES) {
    await db.query(
      `INSERT INTO ${schema}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id,
          current_semester, admission_date, cohort_year, status, updated_at)
       VALUES ($1, 'Synthetic Student', $2, $3, '3000000000', 'Synthetic School',
               $4, 1, '2027-01-20', 2027, $5, now())`,
      [id, document, `${id}@example.com`, programId, status],
    );
  }
}

async function countRows(schema: string): Promise<number> {
  const { rows } = await db.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM ${schema}.self_reports`,
  );
  return Number(rows[0]?.count);
}

describe('Self-reports persistence (PostgreSQL)', () => {
  beforeAll(async () => {
    const password = randomBytes(16).toString('hex');
    container = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    databaseUrl = `postgres://postgres:${password}@${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
    db = new pg.Pool({ connectionString: databaseUrl });
    run([PRISMA_CLI, 'migrate', 'deploy']);

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [() => ({ DATABASE_URL: databaseUrl })],
        }),
        AuthorizationModule.forRoot(),
        PrismaModule,
        GlobalStandInsModule,
        AuditModule,
        // The module as the application would bind it: Prisma DAOs and the
        // HU-06 lookup. Only the trend calculator, still undefined, is replaced.
        SelfReportsModule,
      ],
    })
      .overrideProvider(SelfReportTrendCalculator)
      .useValue(trends)
      .compile();
    app = await moduleRef.init();
    prisma = app.get(PrismaService);
    transactions = app.get(TenantTransactionRunner);
    reports = app.get(SelfReportDao);
    forms = app.get(SelfReportFormDao);

    await seedDatabase();
  }, 300_000);

  afterAll(async () => {
    await app?.close();
    await db?.end();
    await container?.stop();
  });

  describe('forms', () => {
    it('reads the single active version with its questions', async () => {
      await expect(forms.findActive()).resolves.toEqual([
        expect.objectContaining({
          id: FORM_V1,
          version: 1,
          questions: storedQuestions(),
        }),
      ]);
    });

    it('keeps the version unique and positive', async () => {
      await expect(
        prisma.selfReportForm.create({
          data: { id: 'form-dup', version: 1, questions: [], active: false },
        }),
      ).rejects.toThrow();
      await expect(
        db.query(
          `INSERT INTO public.self_report_forms (id, version, questions, active)
           VALUES ('form-zero', 0, '[]', false)`,
        ),
      ).rejects.toThrow(/self_report_forms_version_check/);
    });

    it('rejects a malformed active version, like the simulated seed', async () => {
      await prisma.selfReportForm.create({
        data: {
          id: 'form-seed-format',
          version: 90,
          questions: [{ id: 'mood', text: 'Synthetic', type: 'text' }],
          active: true,
        },
      });
      try {
        await expect(forms.findActive()).rejects.toThrow(
          InvalidSelfReportFormError,
        );
      } finally {
        await prisma.selfReportForm.update({
          where: { id: 'form-seed-format' },
          data: { active: false },
        });
      }
    });
  });

  describe('DAO', () => {
    it('stores the report in the schema of its IES and reads it back', async () => {
      const created = await transactions.run(IES_A, (tx) =>
        reports.create(newReport(), tx),
      );

      expect(created).toMatchObject({
        iesId: IES_A,
        beneficiaryId: 'ben-a1',
        answers: syntheticAnswers(),
        trend: 'NEUTRAL',
        submittedAt: MARCH_NOW,
      });
      await expect(countRows(SCHEMA_A)).resolves.toBe(1);
      await expect(countRows(SCHEMA_B)).resolves.toBe(0);
      await expect(reports.findById(created.id)).resolves.toEqual(created);
      await expect(
        reports.findByWindow({
          iesId: IES_A,
          beneficiaryId: 'ben-a1',
          periodId: PERIOD,
          windowName: 'March',
        }),
      ).resolves.toEqual(created);
    });

    it('does not find a window of one IES in the schema of another', async () => {
      await expect(
        reports.findByWindow({
          iesId: IES_B,
          beneficiaryId: 'ben-a1',
          periodId: PERIOD,
          windowName: 'March',
        }),
      ).resolves.toBeNull();
    });

    it('lets the unique index reject a second report of the window', async () => {
      await expect(reports.create(newReport())).rejects.toThrow(
        DuplicateSelfReportError,
      );
    });

    it('keeps one of two concurrent submissions of the same window', async () => {
      const key = { beneficiaryId: 'ben-a2', windowName: 'March' };
      const results = await Promise.allSettled([
        transactions.run(IES_A, (tx) => reports.create(newReport(key), tx)),
        transactions.run(IES_A, (tx) => reports.create(newReport(key), tx)),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const [rejected] = results.filter((r) => r.status === 'rejected');
      expect(rejected?.reason).toBeInstanceOf(DuplicateSelfReportError);
    });

    it('does not turn a foreign-key failure into a duplicate', async () => {
      const failure = reports.create(
        newReport({ windowName: 'June', formId: 'missing-form' }),
      );
      await expect(failure).rejects.toThrow();
      await expect(failure).rejects.not.toBeInstanceOf(
        DuplicateSelfReportError,
      );
    });

    it('rolls the report back when the transaction fails after the insert', async () => {
      const before = await countRows(SCHEMA_B);

      await expect(
        transactions.run(IES_B, async (tx) => {
          await reports.create(
            newReport({ iesId: IES_B, beneficiaryId: 'ben-b1' }),
            tx,
          );
          throw new Error('audit failed');
        }),
      ).rejects.toThrow('audit failed');
      await expect(countRows(SCHEMA_B)).resolves.toBe(before);
    });

    it('refuses to read answers stored in another format', async () => {
      const id = randomUUID();
      await db.query(
        `INSERT INTO ${SCHEMA_A}.self_reports
           (id, beneficiary_id, period_id, window_name, form_id, answers, trend)
         VALUES ($1, 'ben-a2', $2, 'Seeded', $3, '{"mood": "Synthetic"}', 'POSITIVE')`,
        [id, PERIOD, FORM_V1],
      );

      await expect(reports.findById(id)).rejects.toThrow(
        UnreadableSelfReportError,
      );
      // The list carries no answers, so the row is still listed.
      const { data } = await reports.findAll({
        beneficiaryId: 'ben-a2',
        page: 1,
        limit: 10,
      });
      expect(data.map((row) => row.id)).toContain(id);
    });
  });

  describe('beneficiary read through HU-06', () => {
    it('lets an ACTIVE student answer an open window', async () => {
      await expect(
        app
          .get(SelfReportsService)
          .availability(studentUser('ben-a2', IES_A), JUNE_NOW),
      ).resolves.toMatchObject({ status: 'AVAILABLE' });
    });

    it('reports a SUSPENDED beneficiary as not eligible (provisional rule)', async () => {
      await expect(
        app
          .get(SelfReportsService)
          .availability(studentUser('ben-a3', IES_A), MARCH_NOW),
      ).resolves.toMatchObject({ status: 'NOT_ELIGIBLE' });
    });

    it.each([
      ['a missing beneficiary', studentUser('ben-missing', IES_A)],
      [
        'an account whose IES is not the beneficiary IES',
        studentUser('ben-a1', IES_B),
      ],
    ])('answers 404 for %s', async (_case, user) => {
      await expect(
        app.get(SelfReportsService).availability(user, JUNE_NOW),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('service over PostgreSQL', () => {
    it('stores, audits and then publishes the submission', async () => {
      const student = studentUser('ben-b1', IES_B);
      const seen: Array<{ rows: number; payload: object }> = [];
      app
        .get(EventSubscriber)
        .subscribe(SELF_REPORT_SUBMITTED_EVENT, async (payload) => {
          // Another connection sees the row only after the commit.
          seen.push({ rows: await countRows(SCHEMA_B), payload });
        });
      trends.trend = 'ON_ALERT';

      const report = await app
        .get(SelfReportsService)
        .submit(
          student,
          { formId: FORM_V1, answers: syntheticAnswers() },
          JUNE_NOW,
        );

      expect(seen).toEqual([
        {
          rows: 1,
          payload: expect.objectContaining({
            selfReportId: report.id,
            iesId: IES_B,
            trend: 'ON_ALERT',
          }),
        },
      ]);
      expect(JSON.stringify(seen)).not.toContain('SOMETIMES');

      const { rows } = await db.query(
        `SELECT user_id, ies_id, student_id, action, new_value
         FROM public.audit_logs WHERE entity = 'self_reports' AND entity_id = $1`,
        [report.id],
      );
      expect(rows).toEqual([
        {
          user_id: student.id,
          ies_id: IES_B,
          student_id: 'ben-b1',
          action: 'CREATE',
          new_value: { periodId: PERIOD, windowName: 'June', formId: FORM_V1 },
        },
      ]);
    });

    it('answers 409 to a second submission and stores nothing more', async () => {
      const student = studentUser('ben-b1', IES_B);
      const before = await countRows(SCHEMA_B);

      await expect(
        app
          .get(SelfReportsService)
          .submit(
            student,
            { formId: FORM_V1, answers: syntheticAnswers() },
            JUNE_NOW,
          ),
      ).rejects.toThrow(ConflictException);
      await expect(countRows(SCHEMA_B)).resolves.toBe(before);
    });

    it('keeps the form version a report was answered with', async () => {
      await prisma.selfReportForm.update({
        where: { id: FORM_V1 },
        data: { active: false },
      });
      await prisma.selfReportForm.create({
        data: { id: FORM_V2, version: 2, questions: storedQuestions() },
      });

      const { data } = await reports.findAll({
        beneficiaryId: 'ben-a1',
        page: 1,
        limit: 10,
      });
      expect(data.map((row) => row.formId)).toEqual([FORM_V1]);
      // The foreign key keeps an answered version from being deleted.
      await expect(
        prisma.selfReportForm.delete({ where: { id: FORM_V1 } }),
      ).rejects.toThrow();
    });
  });

  describe('queries', () => {
    const ids = (page: { data: Array<{ beneficiaryId: string }> }) =>
      page.data.map((row) => row.beneficiaryId).sort();

    it('lists every IES for a global user, newest first', async () => {
      const page = await app
        .get(SelfReportQueryService)
        .findAll({ page: 1, limit: 50 }, adminUser);

      expect(new Set(page.data.map((row) => row.iesId))).toEqual(
        new Set([IES_A, IES_B]),
      );
      const times = page.data.map((row) => row.submittedAt.getTime());
      expect(times).toEqual([...times].sort((a, b) => b - a));
      expect(page.meta.total).toBe(page.data.length);
    });

    it('restricts an operator to its IES even when it asks for another', async () => {
      const operator = operatorOf(IES_A);
      const queries = app.get(SelfReportQueryService);

      const own = await queries.findAll({ page: 1, limit: 50 }, operator);
      expect(own.data.every((row) => row.iesId === IES_A)).toBe(true);
      const other = await queries.findAll(
        { page: 1, limit: 50, iesId: IES_B },
        operator,
      );
      expect(other.data).toEqual([]);
    });

    it('filters by document, program and submission date', async () => {
      const filter = (extra: object) =>
        reports.findAll({ page: 1, limit: 50, ...extra });

      expect(ids(await filter({ documentNumber: 'SR-INT-B1' }))).toEqual([
        'ben-b1',
      ]);
      expect(ids(await filter({ programId: PROGRAM_B }))).toEqual(['ben-b1']);
      expect(
        ids(
          await filter({
            dateFrom: new Date(JUNE.start),
            dateTo: new Date(JUNE.end),
          }),
        ),
      ).toEqual(['ben-b1']);
    });

    it('shows a student only its own history', async () => {
      const page = await app
        .get(SelfReportQueryService)
        .findAll({ page: 1, limit: 50 }, studentUser('ben-a1', IES_A));

      expect(ids(page)).toEqual(['ben-a1']);
    });
  });
});
