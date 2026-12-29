import { Global, Module } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../../src/app.module.js';
import { CommonModule } from '../../../src/common/common.module.js';
import { BeneficiaryStatus, Role } from '../../../src/common/enums/index.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { XLSX_CONTENT_TYPE } from '../../../src/common/utils/xlsx-writer.js';
import { AcademicPeriodsModule } from '../../../src/modules/academic-periods/academic-periods.module.js';
import { IMPORT_LIMITS } from '../../../src/modules/beneficiaries/import/import-template.js';
import { readFirstWorksheet } from '../../../src/modules/beneficiaries/import/xlsx-reader.js';
import { SelfReportBeneficiaryLookup } from '../../../src/modules/self-reports/beneficiary-lookup.js';
import { SelfReportFormDao } from '../../../src/modules/self-reports/dao/self-report-form.dao.js';
import { SelfReportQuestionDao } from '../../../src/modules/self-reports/dao/self-report-question.dao.js';
import { SelfReportDao } from '../../../src/modules/self-reports/dao/self-report.dao.js';
import {
  selfReportAvailabilityResponseSchema,
  selfReportDetailResponseSchema,
  selfReportFormPageResponseSchema,
  selfReportFormResponseSchema,
  selfReportPageResponseSchema,
  selfReportQuestionPageResponseSchema,
  selfReportQuestionResponseSchema,
  selfReportResponseSchema,
} from '../../../src/modules/self-reports/schemas/self-report-response.schema.js';
import { SelfReportAvailabilityController } from '../../../src/modules/self-reports/self-report-availability.controller.js';
import { SelfReportExportsController } from '../../../src/modules/self-reports/self-report-exports.controller.js';
import { SelfReportFormsController } from '../../../src/modules/self-reports/self-report-forms.controller.js';
import { SelfReportQuestionsController } from '../../../src/modules/self-reports/self-report-questions.controller.js';
import { SelfReportsController } from '../../../src/modules/self-reports/self-reports.controller.js';
import { StudentRiskRefresher } from '../../../src/common/ports/student-risk-refresher.js';
import { SelfReportsModule } from '../../../src/modules/self-reports/self-reports.module.js';
import { SelfReportContextService } from '../../../src/modules/self-reports/services/self-report-context.service.js';
import { SelfReportExportService } from '../../../src/modules/self-reports/services/self-report-export.service.js';
import { SelfReportFormCatalog } from '../../../src/modules/self-reports/services/self-report-form-catalog.service.js';
import { SelfReportFormsService } from '../../../src/modules/self-reports/services/self-report-forms.service.js';
import { SelfReportQueryService } from '../../../src/modules/self-reports/services/self-report-query.service.js';
import { SelfReportsService } from '../../../src/modules/self-reports/services/self-reports.service.js';
import {
  optionId,
  syntheticAnswers,
  syntheticBank,
  syntheticForm,
} from '../../fixtures/self-reports.js';
import { FakeTenantTransactionRunner } from '../../fakes/recording-ports.js';
import {
  conflictErrorSchema,
  forbiddenErrorSchema,
  notFoundErrorSchema,
  unauthorizedErrorSchema,
  validationErrorSchema,
} from '../../helpers/self-report-error-bodies.js';
import {
  FakeSelfReportBeneficiaryLookup,
  FakeSelfReportDao,
  FakeSelfReportFormDao,
  FakeSelfReportQuestionDao,
} from '../../fakes/self-report-fakes.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

/**
 * e2e runs without PostgreSQL, so nothing provides the tenant runner that
 * PrismaModule gives the application.
 */
@Global()
@Module({
  providers: [
    { provide: TenantTransactionRunner, useClass: FakeTenantTransactionRunner },
  ],
  exports: [TenantTransactionRunner],
})
class InMemoryTenantTransactionsModule {}

// Keep JWT issuance and window selection on the same reporting date year-round.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-03-10T15:00:00Z'));
});
afterAll(() => {
  vi.useRealTimers();
});
const DAY_MS = 24 * 60 * 60 * 1000;
const fromNow = (days: number) =>
  new Date(Date.now() + days * DAY_MS).toISOString();
const body = { formId: 'form-v1', answers: syntheticAnswers() };

/** Opens a period whose window "Current" contains the test date. */
async function openPeriodWithCurrentWindow(
  admin: ApiSession,
  code: string,
): Promise<string> {
  const created = await admin
    .post('/academic-periods', {
      code,
      startDate: fromNow(-30),
      endDate: fromNow(60),
      gradeDeadline: fromNow(70),
      selfReportWindows: [
        { name: 'Current', startDate: fromNow(-1), endDate: fromNow(1) },
        { name: 'Later', startDate: fromNow(10), endDate: fromNow(15) },
      ],
    })
    .expect(201);
  const { id } = created.body as { id: string };
  await admin.post(`/academic-periods/${id}/open`).expect(200);
  return id;
}

/**
 * The real controllers and services of SelfReportsModule over TEST DOUBLES
 * for what needs PostgreSQL (bank, versions, reports and the HU-06 lookup):
 * e2e proves the HTTP contract, test/self-reports.integration-spec.ts proves
 * the persistence. The bank and its version 1 are synthetic.
 */
function doublesFor({ scored }: { scored: boolean }) {
  const doubles = {
    questions: new FakeSelfReportQuestionDao(syntheticBank({ scored })),
    forms: new FakeSelfReportFormDao(),
    reports: new FakeSelfReportDao(),
    beneficiaries: new FakeSelfReportBeneficiaryLookup(),
  };
  doubles.forms.versions.push(
    syntheticForm({ questions: syntheticBank({ scored }) }),
  );

  @Module({
    imports: [CommonModule, AcademicPeriodsModule],
    controllers: [
      SelfReportQuestionsController,
      SelfReportFormsController,
      SelfReportAvailabilityController,
      SelfReportsController,
      SelfReportExportsController,
    ],
    providers: [
      SelfReportFormCatalog,
      SelfReportContextService,
      SelfReportFormsService,
      SelfReportsService,
      SelfReportQueryService,
      SelfReportExportService,
      { provide: SelfReportQuestionDao, useValue: doubles.questions },
      { provide: SelfReportFormDao, useValue: doubles.forms },
      { provide: SelfReportDao, useValue: doubles.reports },
      { provide: SelfReportBeneficiaryLookup, useValue: doubles.beneficiaries },
      { provide: StudentRiskRefresher, useValue: { refresh: async () => {} } },
    ],
  })
  class SelfReportRoutesModule {}

  return {
    ...doubles,
    start: () =>
      TestApi.start([InMemoryTenantTransactionsModule, SelfReportRoutesModule]),
  };
}

const matches = (
  schema: { safeParse(value: unknown): { success: boolean } },
  value: unknown,
) => expect(schema.safeParse(value).success).toBe(true);

/** Title, generation and filters come before the column names. */
const TABLE_FIRST_ROW = 4;

/**
 * Reads the table of the downloaded workbook back with the hardened reader
 * of HU-06: column names first, each cell by position ('' when empty).
 */
function cellsOf(file: Buffer): string[][] {
  const rows = readFirstWorksheet(new Uint8Array(file), IMPORT_LIMITS).rows;
  const table = rows.filter(({ rowNumber }) => rowNumber >= TABLE_FIRST_ROW);
  const width = Math.max(
    0,
    ...table.flatMap(({ cells }) =>
      [...cells.keys()].map((index) => index + 1),
    ),
  );
  return table.map(({ cells }) =>
    Array.from({ length: width }, (_, index) => {
      const cell = cells.get(index);
      if (cell?.kind === 'text') return cell.value;
      if (cell?.kind === 'number') return String(cell.value);
      return '';
    }),
  );
}

/** The heading of the downloaded workbook, as text. */
function headingOf(file: Buffer): string {
  return readFirstWorksheet(new Uint8Array(file), IMPORT_LIMITS)
    .rows.filter(({ rowNumber }) => rowNumber < TABLE_FIRST_ROW)
    .flatMap(({ cells }) => [...cells.values()])
    .map((cell) => (cell.kind === 'text' ? cell.value : ''))
    .join(' | ');
}

describe('SelfReportsModule registration', () => {
  it('is served by the application with every controller', () => {
    const controllers: unknown[] =
      Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, SelfReportsModule) ?? [];
    const appImports: unknown[] =
      Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule) ?? [];

    expect(appImports).toContain(SelfReportsModule);
    expect(controllers).toEqual(
      expect.arrayContaining([
        SelfReportQuestionsController,
        SelfReportFormsController,
        SelfReportAvailabilityController,
        SelfReportsController,
        SelfReportExportsController,
      ]),
    );
  });
});

describe('Self-reports (e2e): access', () => {
  const doubles = doublesFor({ scored: true });
  let api: TestApi;

  beforeAll(async () => {
    doubles.beneficiaries.beneficiaries.push({
      id: 'b1',
      iesId: 'ies-a',
      status: BeneficiaryStatus.ACTIVE,
    });
    api = await doubles.start();
  });

  afterAll(() => api?.close());

  it('answers 401 without a token', async () => {
    const anonymous = api.anonymous();
    for (const response of [
      await anonymous.get('/self-report-questions'),
      await anonymous.get('/self-report-forms'),
      await anonymous.post('/self-report-forms', { questionIds: ['sq-1'] }),
      await anonymous.get('/self-report-availability'),
      await anonymous.post('/self-reports', body),
      await anonymous.get('/self-reports'),
      await anonymous.get('/self-reports/r1'),
      await anonymous.get('/self-report-exports'),
    ]) {
      expect(response.status).toBe(401);
      matches(unauthorizedErrorSchema, response.body);
    }
  });

  it.each([Role.SUPERVISOR, Role.IES_OPERATOR, Role.STUDENT])(
    'keeps the configuration for the administrator: 403 to %s',
    async (role) => {
      const session =
        role === Role.STUDENT
          ? await api.signInAsStudent('b1', 'ies-a')
          : await api.signInAs(
              role,
              role === Role.IES_OPERATOR ? 'ies-a' : undefined,
            );
      for (const response of [
        await session.get('/self-report-questions'),
        await session.get('/self-report-questions/sq-1'),
        await session.get('/self-report-forms'),
        await session.get('/self-report-forms/form-v1'),
        await session.post('/self-report-forms', { questionIds: ['sq-1'] }),
      ]) {
        expect(response.status).toBe(403);
        matches(forbiddenErrorSchema, response.body);
      }
    },
  );

  it.each([Role.ADMIN, Role.SUPERVISOR, Role.IES_OPERATOR])(
    'keeps the student routes for students: 403 to %s',
    async (role) => {
      const session = await api.signInAs(
        role,
        role === Role.IES_OPERATOR ? 'ies-a' : undefined,
      );
      for (const response of [
        await session.get('/self-report-availability'),
        await session.post('/self-reports', body),
      ]) {
        expect(response.status).toBe(403);
        matches(forbiddenErrorSchema, response.body);
      }
    },
  );

  it('answers 403 to a student on the export', async () => {
    const student = await api.signInAsStudent('b1', 'ies-a');
    const response = await student.get('/self-report-exports').expect(403);
    matches(forbiddenErrorSchema, response.body);
  });

  it('answers 409 to a student account without an institution', async () => {
    const orphan = await api.signInAsStudent('b9');
    const response = await orphan.get('/self-report-availability').expect(409);
    matches(conflictErrorSchema, response.body);
  });
});

describe('Self-reports (e2e): configuration by the administrator', () => {
  const doubles = doublesFor({ scored: true });
  let api: TestApi;
  let admin: ApiSession;

  beforeAll(async () => {
    api = await doubles.start();
    admin = await api.signInAs(Role.ADMIN);
  });

  afterAll(() => api?.close());

  it('lists the bank with the options and their scores', async () => {
    const page = await admin.get('/self-report-questions?limit=2').expect(200);
    matches(selfReportQuestionPageResponseSchema, page.body);
    expect(page.body).toMatchObject({
      data: [{ id: 'sq-1' }, { id: 'sq-2' }],
      meta: { total: 5, hasNext: true },
    });

    const question = await admin.get('/self-report-questions/sq-3').expect(200);
    matches(selfReportQuestionResponseSchema, question.body);
    expect(question.body).toMatchObject({
      responseType: 'BINARY',
      options: [
        { value: 'YES', label: 'Sí', score: 0 },
        { value: 'NO', label: 'No', score: 4 },
      ],
    });

    const missing = await admin.get('/self-report-questions/nope').expect(404);
    matches(notFoundErrorSchema, missing.body);
  });

  it('shows the current version and whether it can score', async () => {
    const current = await admin
      .get('/self-report-forms?active=true')
      .expect(200);
    matches(selfReportFormPageResponseSchema, current.body);
    expect(current.body).toMatchObject({
      data: [{ id: 'form-v1', questionCount: 5, scoringComplete: true }],
    });

    const form = await admin.get('/self-report-forms/form-v1').expect(200);
    matches(selfReportFormResponseSchema, form.body);
  });

  it('enables a subset as a new version, with 201 and Location', async () => {
    const created = await admin
      .post('/self-report-forms', { questionIds: ['sq-3', 'sq-1', 'sq-4'] })
      .expect(201);

    matches(selfReportFormResponseSchema, created.body);
    const { id } = created.body as { id: string };
    expect(created.headers.location).toBe(`/api/v1/self-report-forms/${id}`);
    expect(created.body).toMatchObject({
      version: 2,
      active: true,
      scoringComplete: true,
      questions: [{ id: 'sq-1' }, { id: 'sq-3' }, { id: 'sq-4' }],
    });

    const versions = await admin.get('/self-report-forms').expect(200);
    expect(versions.body).toMatchObject({
      data: [
        { version: 2, active: true },
        { version: 1, active: false },
      ],
    });
  });

  it('publishes the scoring sent with the version', async () => {
    const trendBands = [
      { trend: 'ON_ALERT', minimum: 0 },
      { trend: 'POSITIVE', minimum: 5 },
    ];
    const created = await admin
      .post('/self-report-forms', {
        questionIds: ['sq-3'],
        scoring: {
          optionScores: [
            { optionId: 'sq-3-yes', score: 0 },
            { optionId: 'sq-3-no', score: 10 },
          ],
          trendBands,
        },
      })
      .expect(201);

    matches(selfReportFormResponseSchema, created.body);
    expect(created.body).toMatchObject({
      active: true,
      scoringComplete: true,
      trendBands,
      questions: [{ options: [{ score: 0 }, { score: 10 }] }],
    });
  });

  it.each([
    ['no questions', { questionIds: [] }],
    ['a repeated question', { questionIds: ['sq-1', 'sq-1'] }],
    ['an unknown question', { questionIds: ['srq-99'] }],
    ['a conditional question without its parent', { questionIds: ['sq-4'] }],
    ['bands out of the scoring', { questionIds: ['sq-1'], trendBands: [] }],
    [
      'an incomplete scoring',
      {
        questionIds: ['sq-1'],
        scoring: {
          optionScores: [],
          trendBands: [{ trend: 'NEUTRAL', minimum: 1 }],
        },
      },
    ],
  ])('answers 400 to %s', async (_case, payload) => {
    const response = await admin
      .post('/self-report-forms', payload)
      .expect(400);
    matches(validationErrorSchema, response.body);
  });
});

describe('Self-reports (e2e): student flow, queries and export', () => {
  const { reports, beneficiaries, start } = doublesFor({ scored: true });
  let api: TestApi;
  let admin: ApiSession;
  let student: ApiSession;
  let reportId: string;

  beforeAll(async () => {
    beneficiaries.beneficiaries.push(
      { id: 'b1', iesId: 'ies-a', status: BeneficiaryStatus.ACTIVE },
      { id: 'b2', iesId: 'ies-b', status: BeneficiaryStatus.ACTIVE },
      { id: 'b4', iesId: 'ies-a', status: BeneficiaryStatus.ACTIVE },
    );
    reports.profiles.set('b1', {
      documentNumber: '1000000001',
      fullName: 'Synthetic A',
      programId: 'prog-a',
    });
    reports.profiles.set('b2', {
      documentNumber: '1000000002',
      fullName: 'Synthetic B',
      programId: 'prog-b',
    });

    api = await start();
    admin = await api.signInAs(Role.ADMIN);
    student = await api.signInAsStudent('b1', 'ies-a');
  });

  afterAll(() => api?.close());

  it('tells the student that no window is open before any period opens', async () => {
    const response = await student.get('/self-report-availability').expect(200);
    expect(response.body).toEqual({
      status: 'NO_OPEN_WINDOW',
      window: null,
      form: null,
      submission: null,
    });
    const submit = await student.post('/self-reports', body).expect(409);
    matches(conflictErrorSchema, submit.body);
  });

  it('offers the current form, without scores, once the window opens', async () => {
    await openPeriodWithCurrentWindow(admin, 'SR-E2E-1');

    const response = await student.get('/self-report-availability').expect(200);
    matches(selfReportAvailabilityResponseSchema, response.body);
    expect(response.body).toMatchObject({
      status: 'AVAILABLE',
      window: { windowName: 'Current' },
      form: { id: 'form-v1', version: 1 },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/score|trendBands/);
  });

  it('rejects bodies that try to choose the student, window, score or trend', async () => {
    for (const extra of [
      { beneficiaryId: 'b2' },
      { iesId: 'ies-b' },
      { windowName: 'March' },
      { trend: 'POSITIVE' },
      { score: 4 },
    ]) {
      const response = await student
        .post('/self-reports', { ...body, ...extra })
        .expect(400);
      matches(validationErrorSchema, response.body);
    }
  });

  it('validates the answers and the version before storing', async () => {
    const foreignOption = await student
      .post('/self-reports', {
        formId: 'form-v1',
        answers: body.answers.map((answer) =>
          answer.questionId === 'sq-1'
            ? { ...answer, optionId: optionId('sq-2', 'A_LOT') }
            : answer,
        ),
      })
      .expect(400);
    matches(validationErrorSchema, foreignOption.body);

    const incomplete = await student
      .post('/self-reports', { ...body, answers: body.answers.slice(1) })
      .expect(400);
    expect(JSON.stringify(incomplete.body)).toContain('\\"S1\\" is required');

    const hiddenConditional = await student
      .post('/self-reports', {
        ...body,
        answers: [...body.answers, { questionId: 'sq-4', text: 'Tutoring' }],
      })
      .expect(400);
    matches(validationErrorSchema, hiddenConditional.body);

    const replaced = await student
      .post('/self-reports', { ...body, formId: 'form-v0' })
      .expect(409);
    matches(conflictErrorSchema, replaced.body);
    expect(reports.reports).toEqual([]);
  });

  it('stores the submission once, with its trend, and then shows its result', async () => {
    const answers = [
      ...body.answers.filter(({ questionId }) => questionId !== 'sq-3'),
      { questionId: 'sq-3', optionId: optionId('sq-3', 'YES') },
      { questionId: 'sq-4', text: 'Tutoring' },
    ];
    const created = await student
      .post('/self-reports', { formId: 'form-v1', answers })
      .expect(201);

    matches(selfReportResponseSchema, created.body);
    reportId = (created.body as { id: string }).id;
    expect(created.headers.location).toBe(`/api/v1/self-reports/${reportId}`);
    // Synthetic scoring: (4 + 4 + 0 + 4) / 4 = 3, POSITIVE.
    expect(created.body).toMatchObject({
      iesId: 'ies-a',
      beneficiaryId: 'b1',
      windowName: 'Current',
      trend: 'POSITIVE',
    });
    expect((created.body as { answers: unknown[] }).answers).toHaveLength(5);

    const availability = await student
      .get('/self-report-availability')
      .expect(200);
    expect(availability.body).toMatchObject({
      status: 'ALREADY_SUBMITTED',
      form: null,
      submission: { id: reportId, trend: 'POSITIVE' },
    });

    const duplicate = await student.post('/self-reports', body).expect(409);
    matches(conflictErrorSchema, duplicate.body);
  });

  it('shows the student its own answers and questions, without the scoring', async () => {
    const own = await student.get(`/self-reports/${reportId}`).expect(200);
    matches(selfReportDetailResponseSchema, own.body);
    expect((own.body as { answers: unknown[] }).answers).toHaveLength(5);
    expect(own.body).toMatchObject({ form: { id: 'form-v1', version: 1 } });
    expect(JSON.stringify(own.body)).not.toMatch(/score|scored|trendBands/);
  });

  it('keeps a student inside its own reports', async () => {
    const other = await api.signInAsStudent('b2', 'ies-b');
    await other.post('/self-reports', body).expect(201);

    const notFound = await other.get(`/self-reports/${reportId}`).expect(404);
    matches(notFoundErrorSchema, notFound.body);
    const own = await other.get('/self-reports').expect(200);
    expect(
      (own.body as { data: Array<{ beneficiaryId: string }> }).data.map(
        (row) => row.beneficiaryId,
      ),
    ).toEqual(['b2']);
  });

  it('hides the reports of another IES from an operator', async () => {
    const operatorB = await api.signInAs(Role.IES_OPERATOR, 'ies-b');
    await operatorB.get(`/self-reports/${reportId}`).expect(404);
    const filtered = await operatorB
      .get('/self-reports?iesId=ies-a')
      .expect(200);
    expect((filtered.body as { meta: { total: number } }).meta.total).toBe(0);
  });

  it('shows the administrator the version answered and the answers', async () => {
    const detail = await admin.get(`/self-reports/${reportId}`).expect(200);
    matches(selfReportDetailResponseSchema, detail.body);
    expect(detail.body).toMatchObject({
      trend: 'POSITIVE',
      documentNumber: '1000000001',
      fullName: 'Synthetic A',
      legacyAnswers: false,
      form: { id: 'form-v1', version: 1 },
    });
    expect((detail.body as { answers: unknown[] }).answers).toContainEqual({
      questionId: 'sq-4',
      optionId: null,
      answerText: 'Tutoring',
    });
    expect(detail.body).toMatchObject({
      form: {
        questions: expect.arrayContaining([
          expect.objectContaining({
            id: 'sq-1',
            scored: true,
            options: expect.arrayContaining([
              expect.objectContaining({ id: 'sq-1-always', score: 4 }),
            ]),
          }),
        ]),
      },
    });
  });

  it('withholds answers and questions from operators and the Secretariat (pending)', async () => {
    const operatorA = await api.signInAs(Role.IES_OPERATOR, 'ies-a');
    const supervisor = await api.signInAs(Role.SUPERVISOR);
    for (const session of [operatorA, supervisor]) {
      const detail = await session.get(`/self-reports/${reportId}`).expect(200);
      matches(selfReportDetailResponseSchema, detail.body);
      expect(detail.body).toMatchObject({
        trend: 'POSITIVE',
        answers: null,
        form: null,
      });
    }
  });

  it('answers a database failure with a generic 500', async () => {
    const other = await api.signInAsStudent('b4', 'ies-a');
    reports.failNextCreateWith = new Error(
      'insert into ies_a.self_reports failed for 1000000004',
    );

    const response = await other.post('/self-reports', body).expect(500);
    expect(response.body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
    });
  });

  it('lists and filters every IES for the Secretariat, without answers', async () => {
    const supervisor = await api.signInAs(Role.SUPERVISOR);
    const page = await supervisor
      .get('/self-reports?documentNumber=1000000001')
      .expect(200);

    matches(selfReportPageResponseSchema, page.body);
    const { data } = page.body as { data: Array<Record<string, unknown>> };
    expect(data).toHaveLength(1);
    expect(data[0]).not.toHaveProperty('answers');
    expect((await admin.get('/self-reports').expect(200)).body).toMatchObject({
      meta: { total: 2 },
    });
  });

  it('answers 400 to invalid list filters', async () => {
    const response = await admin
      .get('/self-reports?dateFrom=2027-04-01&dateTo=2027-03-01')
      .expect(400);
    matches(validationErrorSchema, response.body);
    await admin.get('/self-reports?trend=ON_ALERT').expect(400);
  });

  it('exports the summary as a real XLSX, without answers', async () => {
    const response = await admin
      .get('/self-report-exports?documentNumber=1000000001')
      .responseType('blob')
      .expect(200);

    expect(response.headers['content-type']).toBe(XLSX_CONTENT_TYPE);
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="self-reports.xlsx"',
    );
    const rows = cellsOf(response.body as Buffer);
    expect(headingOf(response.body as Buffer)).toMatch(
      /Beca de tu Vida — Autorreportes.*Generado el .* por .*Filtros: Documento: 1000000001 · Formato: Resumen/,
    );
    expect(rows[0]).toEqual([
      'Fecha de envío',
      'Estudiante',
      'Documento',
      'Tendencia',
      'IES',
      'Programa',
    ]);
    expect(rows.slice(1)).toEqual([
      [
        expect.any(String),
        'Synthetic A',
        '1000000001',
        'Positiva',
        'IES ies-a',
        'Program prog-a',
      ],
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/Tutoring|Siempre/);
  });

  it('exports the answers for the administrator in the DETAILED format', async () => {
    const response = await admin
      .get('/self-report-exports?format=DETAILED&documentNumber=1000000001')
      .responseType('blob')
      .expect(200);

    const [header, row] = cellsOf(response.body as Buffer);
    expect(header?.slice(6)).toEqual([
      'Versión del formulario',
      'S1. Synthetic question 1',
      'S2. Synthetic question 2',
      'S3. Synthetic question 3',
      'S4. Synthetic question 4',
      'S5. Synthetic question 5',
    ]);
    expect(row?.slice(6)).toEqual([
      '1',
      'Siempre',
      'Mucho',
      'Sí',
      'Tutoring',
      'Nunca',
    ]);
  });

  it('refuses the DETAILED export to operators and the Secretariat', async () => {
    for (const session of [
      await api.signInAs(Role.IES_OPERATOR, 'ies-a'),
      await api.signInAs(Role.SUPERVISOR),
    ]) {
      const response = await session
        .get('/self-report-exports?format=DETAILED')
        .expect(403);
      matches(forbiddenErrorSchema, response.body);
    }
  });

  it('limits the export of an operator to its IES', async () => {
    const operatorB = await api.signInAs(Role.IES_OPERATOR, 'ies-b');
    const response = await operatorB
      .get('/self-report-exports')
      .responseType('blob')
      .expect(200);

    expect(cellsOf(response.body as Buffer).slice(1)).toEqual([
      [
        expect.any(String),
        'Synthetic B',
        '1000000002',
        'Muy positiva',
        'IES ies-b',
        'Program prog-b',
      ],
    ]);
  });

  it('answers 400 to invalid export filters', async () => {
    const response = await admin
      .get('/self-report-exports?dateFrom=2027-04-01&dateTo=2027-03-01')
      .expect(400);
    matches(validationErrorSchema, response.body);
    await admin.get('/self-report-exports?page=2').expect(400);
    await admin.get('/self-report-exports?format=FULL').expect(400);
  });
});

describe('Self-reports (e2e): a form without an approved scoring', () => {
  const doubles = doublesFor({ scored: false });
  let api: TestApi;
  let student: ApiSession;

  beforeAll(async () => {
    doubles.beneficiaries.beneficiaries.push({
      id: 'b1',
      iesId: 'ies-a',
      status: BeneficiaryStatus.ACTIVE,
    });
    api = await doubles.start();
    const admin = await api.signInAs(Role.ADMIN);
    student = await api.signInAsStudent('b1', 'ies-a');
    await openPeriodWithCurrentWindow(admin, 'SR-E2E-2');
  });

  afterAll(() => api?.close());

  it('reports FORM_NOT_READY instead of a form', async () => {
    const response = await student.get('/self-report-availability').expect(200);
    expect(response.body).toMatchObject({
      status: 'FORM_NOT_READY',
      form: null,
    });
  });

  it('answers 409, never 501 nor a default trend, and stores nothing', async () => {
    const response = await student.post('/self-reports', body).expect(409);
    matches(conflictErrorSchema, response.body);
    expect(doubles.reports.reports).toEqual([]);
  });
});
