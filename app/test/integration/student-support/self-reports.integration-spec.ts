// cspell:words fflate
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
import { strFromU8, unzipSync } from 'fflate';
import pg from 'pg';
import {
  GenericContainer,
  type StartedTestContainer,
  Wait,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BeneficiaryStatus,
  PeriodStatus,
} from '../../../src/common/enums/index.js';
import { AccessPolicy } from '../../../src/common/guards/access.policy.js';
import { EventSubscriber } from '../../../src/common/ports/event-subscriber.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { PrismaModule } from '../../../src/database/prisma.module.js';
import { PrismaService } from '../../../src/database/prisma.service.js';
import { ScopeService } from '../../../src/modules/auth/index.js';
import { AuditModule } from '../../../src/modules/audit/audit.module.js';
import { BETTER_AUTH } from '../../../src/modules/auth/constants/auth.tokens.js';
import { MailService } from '../../../src/modules/mail/mail.service.js';
import type { PrismaSelfReportDao } from '../../../src/modules/self-reports/dao/prisma-self-report.dao.js';
import {
  DuplicateSelfReportError,
  SelfReportDao,
} from '../../../src/modules/self-reports/dao/self-report.dao.js';
import type { SubmittedAnswer } from '../../../src/modules/self-reports/rules/self-report-answers.js';
import {
  SELF_REPORT_SUBMITTED_EVENT,
  type NewSelfReport,
  type SelfReportAnswer,
  type TrendBand,
} from '../../../src/modules/self-reports/self-reports.types.js';
import { SelfReportWorkbookMapper } from '../../../src/modules/self-reports/mapper/self-report-workbook.mapper.js';
import { SelfReportExportService } from '../../../src/modules/self-reports/services/self-report-export.service.js';
import { SelfReportFormsService } from '../../../src/modules/self-reports/services/self-report-forms.service.js';
import { SelfReportQueryService } from '../../../src/modules/self-reports/services/self-report-query.service.js';
import { SelfReportsService } from '../../../src/modules/self-reports/services/self-reports.service.js';
import { SelfReportsModule } from '../../../src/modules/self-reports/self-reports.module.js';
import { studentUser } from '../../fixtures/self-reports.js';
import { adminUser, operatorOf } from '../../helpers/users.js';

// Every row below is SYNTHETIC: fictitious IES, beneficiaries and answers.
const ROOT = resolve(import.meta.dirname, '../../..');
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
/** The questions this suite enables, from the bank the migration loads. */
const ENABLED = ['srq-01', 'srq-03', 'srq-15', 'srq-17', 'srq-18'];

/**
 * SYNTHETIC scoring for this suite only, NOT the official one (still to be
 * approved): 0 to 4 by option value, Q17 in reverse (YES means the student
 * needs more support), and bands on that scale.
 */
const SYNTHETIC_SCORES: Record<string, number> = {
  ALWAYS: 4,
  FREQUENTLY: 3,
  SOMETIMES: 2,
  RARELY: 1,
  NEVER: 0,
  A_LOT: 4,
  QUITE_A_LOT: 3,
  FAIR: 1,
  YES: 4,
  NO: 0,
};
const SYNTHETIC_BANDS: TrendBand[] = [
  { trend: 'ON_ALERT', minimum: 0 },
  { trend: 'NEUTRAL', minimum: 1.5 },
  { trend: 'POSITIVE', minimum: 2.5 },
  { trend: 'VERY_POSITIVE', minimum: 3.5 },
];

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
/** The version this suite configures through the service. */
let formId: string;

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

/** Option id as the migration builds it: `<question>-<value in kebab case>`. */
const option = (questionId: string, value: string) =>
  `${questionId}-${value.toLowerCase().replaceAll('_', '-')}`;

const chose = (questionId: string, value: string): SubmittedAnswer => ({
  questionId,
  optionId: option(questionId, value),
});

/** Every enabled question answered positively; Q17 NO hides Q18. */
const positiveAnswers = (): SubmittedAnswer[] => [
  chose('srq-01', 'ALWAYS'),
  chose('srq-03', 'A_LOT'),
  chose('srq-15', 'YES'),
  chose('srq-17', 'NO'),
];

/** Title, generation and filters come before the column names. */
const TABLE_FIRST_ROW = 4;

/** Zero-based index of a column name: A → 0, AA → 26. */
const columnIndex = (name: string): number =>
  name
    .split('')
    .reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;

/**
 * The table of the first sheet of a generated XLSX, under the institutional
 * heading: the text or number of each cell by position, '' when empty.
 */
const workbookRows = (file: Uint8Array): string[][] => {
  const xml = strFromU8(
    unzipSync(file)['xl/worksheets/sheet1.xml'] ?? new Uint8Array(),
  );
  const rows = [...xml.matchAll(/<row r="(\d+)"[^>]*>(.*?)<\/row>/gs)]
    .filter(([, number]) => Number(number) >= TABLE_FIRST_ROW)
    .map(([, , cells]) =>
      [
        ...(cells ?? '').matchAll(
          /<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>(.*?)<\/c>)/g,
        ),
      ].map(([, column, body]) => ({
        index: columnIndex(column ?? 'A'),
        value: /<(?:t[^>]*|v)>([^<]*)</.exec(body ?? '')?.[1] ?? '',
      })),
    );
  const width = Math.max(0, ...rows.flat().map(({ index }) => index + 1));
  return rows.map((cells) => {
    const line = Array<string>(width).fill('');
    for (const { index, value } of cells) line[index] = value;
    return line;
  });
};

const stored = (answers: SubmittedAnswer[]): SelfReportAnswer[] =>
  answers.map(({ questionId, optionId, text }) => ({
    questionId,
    optionId: optionId ?? null,
    answerText: text ?? null,
  }));

const newReport = (overrides: Partial<NewSelfReport> = {}): NewSelfReport => ({
  iesId: IES_A,
  beneficiaryId: 'ben-a1',
  periodId: PERIOD,
  windowName: 'March',
  formId,
  answers: stored(positiveAnswers()),
  trend: 'NEUTRAL',
  submittedAt: MARCH_NOW,
  ...overrides,
});

/** Gives the bank the synthetic scores, as an approved scoring would. */
async function scoreBankSynthetically(): Promise<void> {
  for (const [value, score] of Object.entries(SYNTHETIC_SCORES)) {
    await db.query(
      `UPDATE public.self_report_options o SET score = $2
       FROM public.self_report_questions q
       WHERE q.id = o.question_id AND q.scored AND o.value = $1`,
      [value, score],
    );
  }
  await db.query(
    `UPDATE public.self_report_options SET score = 4 - score
     WHERE question_id = 'srq-17'`,
  );
}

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
             '2027-07-22T04:59Z', $2, $3, now())`,
    [
      PERIOD,
      JSON.stringify([
        { name: 'March', startDate: MARCH.start, endDate: MARCH.end },
        { name: 'June', startDate: JUNE.start, endDate: JUNE.end },
      ]),
      PeriodStatus.OPEN,
    ],
  );

  // The trigger of each table fills public.beneficiary_index, which HU-06 reads.
  for (const [id, schema, programId, document, status] of BENEFICIARIES) {
    await db.query(
      `INSERT INTO ${schema}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id,
          current_semester, admission_date, cohort_year, status, status_cause, updated_at)
       VALUES ($1, 'Synthetic Student', $2, $3, '3000000000', 'Synthetic School',
               $4, 1, '2027-01-20', 2027, $5, $6, now())`,
      [
        id,
        document,
        `${id}@example.com`,
        programId,
        status,
        status === BeneficiaryStatus.SUSPENDED ? 'SUSPENSION' : null,
      ],
    );
  }
}

async function countRows(
  schema: string,
  table = 'self_reports',
): Promise<number> {
  const { rows } = await db.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM ${schema}.${table}`,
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
        // The module exactly as the application binds it: Prisma DAOs, the
        // HU-06 lookup and the real trend calculator. Nothing is replaced.
        SelfReportsModule,
      ],
    }).compile();
    app = await moduleRef.init();
    prisma = app.get(PrismaService);
    transactions = app.get(TenantTransactionRunner);
    reports = app.get(SelfReportDao);

    await seedDatabase();
  }, 300_000);

  afterAll(async () => {
    await app?.close();
    await db?.end();
    await container?.stop();
  });

  describe('question bank loaded by the migration', () => {
    it('holds the 26 preset questions in order, with their options', async () => {
      const { rows } = await db.query<{
        code: string;
        response_type: string;
        options: number;
      }>(
        `SELECT q.code, q.response_type::text, COUNT(o.id)::int AS options
         FROM public.self_report_questions q
         LEFT JOIN public.self_report_options o ON o.question_id = q.id
         GROUP BY q.id ORDER BY q.display_order`,
      );

      expect(rows).toHaveLength(26);
      expect(rows[0]).toEqual({
        code: 'Q01',
        response_type: 'FREQUENCY',
        options: 5,
      });
      expect(rows[2]).toEqual({
        code: 'Q03',
        response_type: 'INTENSITY',
        options: 3,
      });
      expect(rows[14]).toEqual({
        code: 'Q15',
        response_type: 'BINARY',
        options: 2,
      });
      expect(rows[17]).toEqual({
        code: 'Q18',
        response_type: 'OPEN_TEXT',
        options: 0,
      });
    });

    it('makes Q18 conditional on YES in Q17, optional and not scored', async () => {
      const { rows } = await db.query(
        `SELECT condition_option_id, required, scored
         FROM public.self_report_questions WHERE code = 'Q18'`,
      );

      expect(rows).toEqual([
        { condition_option_id: 'srq-17-yes', required: false, scored: false },
      ]);
    });

    it('loads no score: the official scoring is not approved', async () => {
      const { rows } = await db.query(
        `SELECT COUNT(*)::int AS scored FROM public.self_report_options
         WHERE score IS NOT NULL`,
      );
      expect(rows).toEqual([{ scored: 0 }]);
    });

    it('lets the database refuse a scored open question', async () => {
      await expect(
        db.query(
          `UPDATE public.self_report_questions SET scored = true WHERE code = 'Q18'`,
        ),
      ).rejects.toThrow(/self_report_questions_open_text_scored_check/);
    });
  });

  describe('without a configured form', () => {
    it('reports FORM_NOT_READY, and refuses submissions with 409', async () => {
      const student = studentUser('ben-a1', IES_A);
      const service = app.get(SelfReportsService);

      await expect(
        service.availability(student, MARCH_NOW),
      ).resolves.toMatchObject({ status: 'FORM_NOT_READY', form: null });
      await expect(
        service.submit(
          student,
          { formId: 'any', answers: positiveAnswers() },
          MARCH_NOW,
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('configuration by the administrator', () => {
    it('saves the enabled questions as an audited version', async () => {
      const form = await app
        .get(SelfReportFormsService)
        .createForm({ questionIds: [...ENABLED].reverse() }, adminUser);
      formId = form.id;

      expect(form).toMatchObject({
        version: 1,
        active: true,
        trendBands: null,
      });
      expect(form.questions.map(({ code }) => code)).toEqual([
        'Q01',
        'Q03',
        'Q15',
        'Q17',
        'Q18',
      ]);
      const { rows } = await db.query(
        `SELECT action, entity, new_value FROM public.audit_logs
         WHERE entity = 'self_report_forms' AND entity_id = $1`,
        [form.id],
      );
      expect(rows).toEqual([
        {
          action: 'CREATE',
          entity: 'self_report_forms',
          new_value: { version: 1, questionIds: ENABLED },
        },
      ]);
    });

    it('keeps a version published without scores FORM_NOT_READY, whatever the bank gets later', async () => {
      const service = app.get(SelfReportsService);
      const student = studentUser('ben-a1', IES_A);

      await expect(
        service.availability(student, MARCH_NOW),
      ).resolves.toMatchObject({ status: 'FORM_NOT_READY' });

      // An approved scoring reaches the bank and the bands the version...
      await scoreBankSynthetically();
      await db.query(
        `UPDATE public.self_report_forms SET trend_bands = $2 WHERE id = $1`,
        [formId, JSON.stringify(SYNTHETIC_BANDS)],
      );
      // ...but version 1 keeps the copy it was published with: no scores.
      await expect(
        service.availability(student, MARCH_NOW),
      ).resolves.toMatchObject({ status: 'FORM_NOT_READY' });
    });

    it('becomes AVAILABLE with a version published with the scoring', async () => {
      const bankScores = async () =>
        (
          await db.query<{ optionId: string; score: number }>(
            `SELECT id AS "optionId", score::float8 AS score
               FROM public.self_report_options
              WHERE score IS NOT NULL ORDER BY id`,
          )
        ).rows;
      const optionScores = await bankScores();
      await db.query('UPDATE public.self_report_options SET score = NULL');

      const form = await app.get(SelfReportFormsService).createForm(
        {
          questionIds: ENABLED,
          scoring: { optionScores, trendBands: SYNTHETIC_BANDS },
        },
        adminUser,
      );
      formId = form.id;
      expect(await bankScores()).toEqual(optionScores);

      expect(form).toMatchObject({ version: 2, trendBands: SYNTHETIC_BANDS });
      await expect(
        app
          .get(SelfReportsService)
          .availability(studentUser('ben-a1', IES_A), MARCH_NOW),
      ).resolves.toMatchObject({ status: 'AVAILABLE', form: { id: formId } });
    });
  });

  describe('DAO and database constraints', () => {
    it('stores the report and one row per answer in the schema of its IES', async () => {
      const created = await transactions.run(IES_A, (tx) =>
        reports.create(newReport(), tx),
      );

      await expect(countRows(SCHEMA_A)).resolves.toBe(1);
      await expect(countRows(SCHEMA_A, 'self_report_answers')).resolves.toBe(4);
      await expect(countRows(SCHEMA_B)).resolves.toBe(0);
      const detail = await reports.findById(created.id);
      expect(detail).toMatchObject({
        id: created.id,
        legacyAnswers: false,
        documentNumber: 'SR-INT-A1',
        iesName: 'Self-reports A',
        programName: 'Program A',
      });
      expect(detail?.answers).toEqual(
        expect.arrayContaining(stored(positiveAnswers())),
      );
      await expect(
        reports.findByWindow({
          iesId: IES_A,
          beneficiaryId: 'ben-a1',
          periodId: PERIOD,
          windowName: 'March',
        }),
      ).resolves.toEqual(created);
    });

    it('detects a renamed window in the submission transaction', async () => {
      const lookup = (gte: Date) =>
        transactions.run(IES_A, (tx) =>
          reports.findByWindow(
            {
              iesId: IES_A,
              beneficiaryId: 'ben-a1',
              periodId: PERIOD,
              windowName: 'Renamed',
              interval: { gte, lte: new Date('2027-03-31T23:59:59-05:00') },
            },
            tx,
          ),
        );
      await expect(lookup(MARCH_NOW)).resolves.toMatchObject({
        windowName: 'March',
      });
      await expect(
        lookup(new Date(MARCH_NOW.getTime() + 1)),
      ).resolves.toBeNull();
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

    it.each([
      [
        'an option of another question',
        [{ questionId: 'srq-01', optionId: 'srq-03-a-lot', answerText: null }],
      ],
      [
        'a question twice',
        [
          { questionId: 'srq-01', optionId: 'srq-01-always', answerText: null },
          { questionId: 'srq-01', optionId: 'srq-01-never', answerText: null },
        ],
      ],
      [
        'both an option and a text',
        [{ questionId: 'srq-01', optionId: 'srq-01-always', answerText: 'x' }],
      ],
      [
        'a blank text',
        [{ questionId: 'srq-18', optionId: null, answerText: ' ' }],
      ],
      [
        'a question missing from the bank',
        [{ questionId: 'srq-99', optionId: null, answerText: 'x' }],
      ],
    ])(
      'lets the database refuse %s, stores nothing, and calls it no duplicate',
      async (_case, answers) => {
        const before = await countRows(SCHEMA_A);
        const failure = transactions.run(IES_A, (tx) =>
          reports.create(newReport({ windowName: 'June', answers }), tx),
        );

        await expect(failure).rejects.toThrow();
        await expect(failure).rejects.not.toBeInstanceOf(
          DuplicateSelfReportError,
        );
        await expect(countRows(SCHEMA_A)).resolves.toBe(before);
      },
    );

    it('rolls the report and its answers back when the transaction fails', async () => {
      const before = await countRows(SCHEMA_B, 'self_report_answers');

      await expect(
        transactions.run(IES_B, async (tx) => {
          await reports.create(
            newReport({ iesId: IES_B, beneficiaryId: 'ben-b1' }),
            tx,
          );
          throw new Error('audit failed');
        }),
      ).rejects.toThrow('audit failed');
      await expect(countRows(SCHEMA_B)).resolves.toBe(0);
      await expect(countRows(SCHEMA_B, 'self_report_answers')).resolves.toBe(
        before,
      );
    });

    it('keeps a report of the old JSON format readable and flagged', async () => {
      const id = randomUUID();
      await db.query(
        `INSERT INTO ${SCHEMA_A}.self_reports
           (id, beneficiary_id, period_id, window_name, form_id, answers, trend)
         VALUES ($1, 'ben-a2', $2, 'Seeded', $3, '{"mood": "Synthetic"}', 'POSITIVE')`,
        [id, PERIOD, formId],
      );

      await expect(reports.findById(id)).resolves.toMatchObject({
        legacyAnswers: true,
        answers: [],
      });
    });
  });

  describe('beneficiary read through HU-06', () => {
    it('reports a SUSPENDED beneficiary as not eligible (provisional rule)', async () => {
      await expect(
        app
          .get(SelfReportsService)
          .availability(studentUser('ben-a3', IES_A), JUNE_NOW),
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

  describe('submission over PostgreSQL', () => {
    it('stores, scores, audits and then publishes the submission', async () => {
      const student = studentUser('ben-b1', IES_B);
      const seen: Array<{ rows: number; payload: object }> = [];
      app
        .get(EventSubscriber)
        .subscribe(SELF_REPORT_SUBMITTED_EVENT, async (payload) => {
          // Another connection sees the row only after the commit.
          seen.push({ rows: await countRows(SCHEMA_B), payload });
        });

      const answers = [
        ...positiveAnswers().filter(
          ({ questionId }) => questionId !== 'srq-17',
        ),
        chose('srq-17', 'YES'),
        { questionId: 'srq-18', text: 'Synthetic support' },
      ];
      const report = await app
        .get(SelfReportsService)
        .submit(student, { formId, answers }, JUNE_NOW);

      // Synthetic scoring: (4 + 4 + 4 + 0, Q17 YES reversed) / 4 = 3.
      expect(report.trend).toBe('POSITIVE');
      await expect(countRows(SCHEMA_B, 'self_report_answers')).resolves.toBe(5);
      expect(seen).toEqual([
        {
          rows: 1,
          payload: expect.objectContaining({
            selfReportId: report.id,
            iesId: IES_B,
            trend: 'POSITIVE',
          }),
        },
      ]);
      expect(JSON.stringify(seen)).not.toMatch(/srq-|Synthetic support/);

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
          new_value: {
            periodId: PERIOD,
            windowName: 'June',
            formId,
            answerCount: 5,
          },
        },
      ]);
    });

    it('answers 409 to a second submission and stores nothing more', async () => {
      const student = studentUser('ben-b1', IES_B);
      const before = await countRows(SCHEMA_B, 'self_report_answers');

      await expect(
        app
          .get(SelfReportsService)
          .submit(student, { formId, answers: positiveAnswers() }, JUNE_NOW),
      ).rejects.toThrow(ConflictException);
      await expect(countRows(SCHEMA_B, 'self_report_answers')).resolves.toBe(
        before,
      );
    });

    it('keeps the version a report answered when the selection changes', async () => {
      const next = await app
        .get(SelfReportFormsService)
        .createForm({ questionIds: ['srq-01', 'srq-02'] }, adminUser);

      expect(next).toMatchObject({ version: 3, trendBands: SYNTHETIC_BANDS });
      const { rows } = await db.query(
        `SELECT version, active FROM public.self_report_forms ORDER BY version`,
      );
      expect(rows).toEqual([
        { version: 1, active: false },
        { version: 2, active: false },
        { version: 3, active: true },
      ]);
      const detail = await app.get(SelfReportQueryService).findOne(
        (
          await reports.findAll({
            beneficiaryId: 'ben-b1',
            page: 1,
            limit: 1,
          })
        ).data[0]?.id ?? '',
        adminUser,
      );
      expect(detail.form).toMatchObject({ id: formId, version: 2 });
      expect(detail.form?.questions).toHaveLength(5);
      // The foreign key keeps an answered version from being deleted.
      await expect(
        prisma.selfReportForm.delete({ where: { id: formId } }),
      ).rejects.toThrow();
    });
  });

  describe('queries and export', () => {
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

    it('restricts an operator to its IES and withholds the answers', async () => {
      const operator = operatorOf(IES_A);
      const queries = app.get(SelfReportQueryService);

      const own = await queries.findAll({ page: 1, limit: 50 }, operator);
      expect(own.data.every((row) => row.iesId === IES_A)).toBe(true);
      const other = await queries.findAll(
        { page: 1, limit: 50, iesId: IES_B },
        operator,
      );
      expect(other.data).toEqual([]);
      await expect(
        queries.findOne(own.data[0]?.id ?? '', operator),
      ).resolves.toMatchObject({ answers: null, form: null });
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

    it('exports the answers of every IES with one query per IES, and audits it', async () => {
      const result = await app
        .get(SelfReportExportService)
        .export({ format: 'DETAILED' }, adminUser);

      const fromB = result.rows.find((row) => row.iesId === IES_B);
      const fromA = result.rows.find(
        (row) => row.iesId === IES_A && row.windowName === 'March',
      );
      expect(result.answers.get(fromB?.id ?? '')).toHaveLength(5);
      expect(result.answers.get(fromA?.id ?? '')).toHaveLength(4);
      expect([...result.forms.keys()]).toEqual([formId]);

      const { rows } = await db.query(
        `SELECT new_value->>'format' AS format, (new_value->>'rows')::int AS rows
         FROM public.audit_logs WHERE action = 'REPORT_EXPORT'`,
      );
      expect(rows).toEqual([{ format: 'DETAILED', rows: result.rows.length }]);
    });
  });

  describe('history across a change of the scoring', () => {
    /** The report of ben-b1, answered on the version of `formId`. */
    const firstReport = async () => {
      const { data } = await reports.findAll({
        beneficiaryId: 'ben-b1',
        page: 1,
        limit: 1,
      });
      const [found] = data;
      if (!found) throw new Error('The report of ben-b1 is missing.');
      return found;
    };

    it('keeps questions, options, scores and trend of a report after the bank changes', async () => {
      const queries = app.get(SelfReportQueryService);
      const report = await firstReport();
      const before = await queries.findOne(report.id, adminUser);

      // The bank changes after the report: a new text, a new label and other
      // scores.
      await db.query(
        `UPDATE public.self_report_questions SET text = 'Changed later' WHERE id = 'srq-01'`,
      );
      await db.query(
        `UPDATE public.self_report_options SET label = 'Siempre (revisado)' WHERE id = 'srq-01-always'`,
      );
      await db.query(
        `UPDATE public.self_report_options SET score = 0 WHERE question_id = 'srq-01'`,
      );
      const next = await app
        .get(SelfReportFormsService)
        .createForm({ questionIds: ENABLED }, adminUser);

      const after = await queries.findOne(report.id, adminUser);
      expect(after.form).toEqual(before.form);
      expect(after.form?.questions[0]?.text).not.toBe('Changed later');
      expect(
        after.form?.questions[0]?.options.find(
          ({ value }) => value === 'ALWAYS',
        )?.score,
      ).toBe(4);
      expect(after.trend).toBe('POSITIVE');
      expect(next.questions[0]).toMatchObject({ text: 'Changed later' });
      expect(next.questions[0]?.options.every(({ score }) => score === 0)).toBe(
        true,
      );
    });

    it('scores a new report with its own version and exports both versions', async () => {
      const current = await app.get(SelfReportFormsService).findForms({
        page: 1,
        limit: 1,
        active: true,
      });
      const newFormId = current.data[0]?.id ?? '';
      const report = await app
        .get(SelfReportsService)
        .submit(
          studentUser('ben-a2', IES_A),
          { formId: newFormId, answers: positiveAnswers() },
          JUNE_NOW,
        );
      // New scoring: (0 + 4 + 4 + 4, Q17 NO reversed) / 4 = 3.
      expect(report.trend).toBe('POSITIVE');

      const result = await app
        .get(SelfReportExportService)
        .export(
          { format: 'DETAILED', dateFrom: new Date(JUNE.start) },
          adminUser,
        );

      const old = result.rows.find((row) => row.beneficiaryId === 'ben-b1');
      const fresh = result.rows.find((row) => row.beneficiaryId === 'ben-a2');
      expect(old?.formId).toBe(formId);
      expect(fresh?.formId).toBe(newFormId);
      expect(new Set(result.forms.keys())).toEqual(
        new Set([formId, newFormId]),
      );
      expect(result.forms.get(formId)?.questions[0]?.text).not.toBe(
        'Changed later',
      );
      expect(result.forms.get(newFormId)?.questions[0]?.text).toBe(
        'Changed later',
      );

      // The file itself: each report under the text and label of its version.
      const oldForm = result.forms.get(formId);
      const newForm = result.forms.get(newFormId);
      const oldText = oldForm?.questions[0]?.text ?? '';
      const sheet = workbookRows(
        SelfReportWorkbookMapper.toWorkbook(result, {
          filters: { format: 'DETAILED', dateFrom: new Date(JUNE.start) },
          requester: 'Synthetic Admin',
          generatedAt: new Date(),
        }),
      );
      const header = sheet[0] ?? [];
      const oldColumn = header.indexOf(
        `Q01. ${oldText} (v${oldForm?.version})`,
      );
      const newColumn = header.indexOf(
        `Q01. Changed later (v${newForm?.version})`,
      );
      expect(oldColumn).toBeGreaterThan(0);
      expect(newColumn).toBeGreaterThan(0);
      const rowOf = (documentNumber: string | undefined) =>
        sheet.find((cells) => cells[2] === documentNumber) ?? [];
      const oldRow = rowOf(old?.documentNumber);
      const freshRow = rowOf(fresh?.documentNumber);
      expect([oldRow[oldColumn], oldRow[newColumn]]).toEqual(['Siempre', '']);
      expect([freshRow[oldColumn], freshRow[newColumn]]).toEqual([
        '',
        'Siempre (revisado)',
      ]);
    });

    it('gives the student its detail without the scoring', async () => {
      const report = await firstReport();

      await expect(
        app
          .get(SelfReportQueryService)
          .findOne(report.id, studentUser('ben-b1', IES_B)),
      ).resolves.toMatchObject({ showScores: false });
    });
  });

  describe('risk after a submission', () => {
    it('leaves an alert open for an ON_ALERT report the weighted level hides', async () => {
      await db.query(
        `INSERT INTO public.risk_policies (scope, ies_id, settings)
         VALUES ('global', NULL, $1)`,
        [
          JSON.stringify({
            mode: 'WEIGHTED',
            weights: {
              ACADEMIC: 25,
              WELLBEING: 25,
              LIFE_PROJECT: 25,
              CONDONATION: 25,
            },
            // No score reaches this band: the overall level stays MINIMAL.
            rules: [
              {
                dimension: 'OVERALL',
                indicator: 'score',
                operator: '>',
                value: 100,
                level: 'HIGH',
              },
            ],
          }),
        ],
      );
      const service = app.get(SelfReportsService);
      const student = studentUser('ben-a1', IES_A);
      const { form } = await service.availability(student, JUNE_NOW);
      const answers = (form?.questions ?? []).flatMap((question) => {
        const [worst] = question.options.toSorted(
          (a, b) => (a.score ?? 0) - (b.score ?? 0),
        );
        return worst ? [chose(question.id, worst.value)] : [];
      });

      const report = await service.submit(
        student,
        { formId: form?.id ?? '', answers },
        JUNE_NOW,
      );

      expect(report.trend).toBe('ON_ALERT');
      const { rows } = await db.query(
        `SELECT a.status::text, a.reason, r.level::text
         FROM ${SCHEMA_A}.alerts a
         JOIN ${SCHEMA_A}.risk_assessments r ON r.id = a.risk_assessment_id
         WHERE a.beneficiary_id = 'ben-a1'`,
      );
      expect(rows).toEqual([
        {
          status: 'OPEN',
          level: 'MINIMAL',
          reason: 'Overall risk is MINIMAL. Self-report is ON_ALERT.',
        },
      ]);
    });
  });

  it('serializes overlapping submissions even across a rename', async () => {
    const submittedAt = new Date('2027-09-10T15:00:00Z');
    const interval = {
      gte: new Date('2027-09-01T05:00:00Z'),
      lte: new Date('2027-09-16T04:59:59Z'),
    };
    const submit = (windowName: string) =>
      transactions.run(IES_A, async (tx) => {
        const data = newReport({ windowName, submittedAt });
        const existing = await reports.findByWindow({ ...data, interval }, tx);
        if (existing) return existing.id;
        return (await reports.create(data, tx)).id;
      });
    const [original, renamed] = await Promise.all([
      submit('September'),
      submit('September renamed'),
    ]);
    expect(original).toBe(renamed);
  });
});
