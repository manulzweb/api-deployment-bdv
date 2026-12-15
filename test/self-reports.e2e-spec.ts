import { Global, Module } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CommonModule } from '../src/common/common.module.js';
import { BeneficiaryStatus, Role } from '../src/common/enums/index.js';
import { TenantTransactionRunner } from '../src/common/ports/tenant-transaction-runner.js';
import { AcademicPeriodsModule } from '../src/modules/academic-periods/academic-periods.module.js';
import { SelfReportBeneficiaryLookup } from '../src/modules/self-reports/beneficiary-lookup.js';
import { SelfReportFormDao } from '../src/modules/self-reports/dao/self-report-form.dao.js';
import { SelfReportDao } from '../src/modules/self-reports/dao/self-report.dao.js';
import {
  conflictErrorSchema,
  forbiddenErrorSchema,
  notFoundErrorSchema,
  notImplementedErrorSchema,
  unauthorizedErrorSchema,
  validationErrorSchema,
} from '../src/modules/self-reports/schemas/self-report-error.schema.js';
import {
  selfReportAvailabilityResponseSchema,
  selfReportFormResponseSchema,
  selfReportPageResponseSchema,
  selfReportResponseSchema,
} from '../src/modules/self-reports/schemas/self-report-response.schema.js';
import { SelfReportsController } from '../src/modules/self-reports/self-reports.controller.js';
import { SelfReportsModule } from '../src/modules/self-reports/self-reports.module.js';
import { SelfReportContextService } from '../src/modules/self-reports/services/self-report-context.service.js';
import { SelfReportQueryService } from '../src/modules/self-reports/services/self-report-query.service.js';
import { SelfReportsService } from '../src/modules/self-reports/services/self-reports.service.js';
import {
  PendingSelfReportTrendCalculator,
  SelfReportTrendCalculator,
} from '../src/modules/self-reports/trend-calculator.js';
import { syntheticAnswers, syntheticForm } from './fixtures/self-reports.js';
import {
  FakeSelfReportBeneficiaryLookup,
  FakeSelfReportDao,
  FakeSelfReportFormDao,
  FakeSelfReportTrendCalculator,
} from './support/self-report-fakes.js';
import { FakeTenantTransactionRunner } from './support/recording-ports.js';
import { TestApi, type ApiSession } from './support/test-api.js';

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

const DAY_MS = 24 * 60 * 60 * 1000;
const fromNow = (days: number) =>
  new Date(Date.now() + days * DAY_MS).toISOString();
const body = { formId: 'form-v1', answers: syntheticAnswers() };

/** Opens a period whose window "Current" contains the real current time. */
async function openPeriodWithCurrentWindow(
  admin: ApiSession,
  code: string,
): Promise<string> {
  const created = await admin
    .post('/academic-periods', {
      code,
      startDate: fromNow(-30),
      endDate: fromNow(60),
      gradeDeadline: fromNow(50),
      selfReportWindows: [
        { name: 'Current', startDate: fromNow(-1), endDate: fromNow(1) },
        { name: 'Later', startDate: fromNow(20), endDate: fromNow(25) },
      ],
    })
    .expect(201);
  const { id } = created.body as { id: string };
  await admin.post(`/academic-periods/${id}/open`).expect(200);
  return id;
}

/** Form DAO double with the synthetic form as the only active version. */
function singleFormDao(): FakeSelfReportFormDao {
  const forms = new FakeSelfReportFormDao();
  forms.forms = [syntheticForm()];
  return forms;
}

/**
 * TEST DOUBLES for what needs PostgreSQL (forms, reports and the HU-06
 * lookup): e2e proves the HTTP contract, test/self-reports.integration-spec.ts
 * proves the persistence. The trend calculator is passed in, so a block can
 * use the adapter bound in production.
 */
function doublesFor(trends: SelfReportTrendCalculator) {
  const doubles = {
    reports: new FakeSelfReportDao(),
    forms: singleFormDao(),
    beneficiaries: new FakeSelfReportBeneficiaryLookup(),
  };

  @Module({
    imports: [CommonModule, AcademicPeriodsModule],
    controllers: [SelfReportsController],
    providers: [
      SelfReportContextService,
      SelfReportsService,
      SelfReportQueryService,
      { provide: SelfReportDao, useValue: doubles.reports },
      { provide: SelfReportFormDao, useValue: doubles.forms },
      { provide: SelfReportBeneficiaryLookup, useValue: doubles.beneficiaries },
      { provide: SelfReportTrendCalculator, useValue: trends },
    ],
  })
  class ProposedRoutesModule {}

  return {
    ...doubles,
    start: () =>
      TestApi.start([InMemoryTenantTransactionsModule, ProposedRoutesModule]),
  };
}

const matches = (
  schema: { safeParse(value: unknown): { success: boolean } },
  value: unknown,
) => expect(schema.safeParse(value).success).toBe(true);

describe('Self-reports (e2e): routes, with the trend formula still pending', () => {
  const doubles = doublesFor(new PendingSelfReportTrendCalculator());
  let api: TestApi;
  let admin: ApiSession;
  let student: ApiSession;

  beforeAll(async () => {
    doubles.beneficiaries.beneficiaries.push({
      id: 'b1',
      iesId: 'ies-a',
      status: BeneficiaryStatus.ACTIVE,
    });
    api = await doubles.start();
    admin = await api.signInAs(Role.ADMIN);
    student = await api.signInAsStudent('b1', 'ies-a');
  });

  afterAll(() => api?.close());

  it('does not publish the proposed routes in the application', () => {
    const controllers: unknown[] =
      Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, SelfReportsModule) ?? [];
    const appImports: unknown[] =
      Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule) ?? [];

    expect(controllers).not.toContain(SelfReportsController);
    expect(appImports).not.toContain(SelfReportsModule);
  });

  it('answers 401 without a token', async () => {
    const anonymous = api.anonymous();
    for (const response of [
      await anonymous.get('/self-reports/availability'),
      await anonymous.get('/self-reports/form'),
      await anonymous.post('/self-reports', body),
      await anonymous.get('/self-reports'),
      await anonymous.get('/self-reports/r1'),
    ]) {
      expect(response.status).toBe(401);
      matches(unauthorizedErrorSchema, response.body);
    }
  });

  it.each([Role.ADMIN, Role.SUPERVISOR, Role.IES_OPERATOR])(
    'answers 403 to %s on the student routes',
    async (role) => {
      const session = await api.signInAs(
        role,
        role === Role.IES_OPERATOR ? 'ies-a' : undefined,
      );
      for (const response of [
        await session.get('/self-reports/availability'),
        await session.get('/self-reports/form'),
        await session.post('/self-reports', body),
      ]) {
        expect(response.status).toBe(403);
        matches(forbiddenErrorSchema, response.body);
      }
    },
  );

  it('tells the student that no window is open before any period opens', async () => {
    const response = await student
      .get('/self-reports/availability')
      .expect(200);
    expect(response.body).toEqual({
      status: 'NO_OPEN_WINDOW',
      window: null,
      submission: null,
    });
    matches(selfReportAvailabilityResponseSchema, response.body);

    const form = await student.get('/self-reports/form').expect(409);
    matches(conflictErrorSchema, form.body);
    const submit = await student.post('/self-reports', body).expect(409);
    matches(conflictErrorSchema, submit.body);
  });

  it('rejects bodies that try to choose the student, window or trend', async () => {
    for (const extra of [
      { beneficiaryId: 'b2' },
      { iesId: 'ies-b' },
      { windowName: 'March' },
      { trend: 'POSITIVE' },
    ]) {
      const response = await student
        .post('/self-reports', { ...body, ...extra })
        .expect(400);
      matches(validationErrorSchema, response.body);
    }
    await student.post('/self-reports', { ...body, answers: [] }).expect(400);
  });

  it('serves availability and form, but answers 501 on submit while the trend is undefined', async () => {
    await openPeriodWithCurrentWindow(admin, 'SR-E2E-1');

    const availability = await student
      .get('/self-reports/availability')
      .expect(200);
    expect(availability.body).toMatchObject({ status: 'AVAILABLE' });
    await student.get('/self-reports/form').expect(200);

    const submit = await student.post('/self-reports', body).expect(501);
    matches(notImplementedErrorSchema, submit.body);
    expect(doubles.reports.reports).toEqual([]);
  });

  it('serves the queries, which depend on no pending adapter', async () => {
    const page = await admin.get('/self-reports').expect(200);
    matches(selfReportPageResponseSchema, page.body);
    const missing = await admin.get('/self-reports/r1').expect(404);
    matches(notFoundErrorSchema, missing.body);
  });

  it('answers 409 to a student account without an institution', async () => {
    const orphan = await api.signInAsStudent('b9');
    const response = await orphan.get('/self-reports/availability').expect(409);
    matches(conflictErrorSchema, response.body);
  });

  it('answers 400 to invalid list filters', async () => {
    const response = await admin
      .get('/self-reports?dateFrom=2027-04-01&dateTo=2027-03-01')
      .expect(400);
    matches(validationErrorSchema, response.body);
    await admin.get('/self-reports?trend=ON_ALERT').expect(400);
  });
});

describe('Self-reports (e2e): proposed contract over test doubles', () => {
  const trends = new FakeSelfReportTrendCalculator();
  const { reports, beneficiaries, start } = doublesFor(trends);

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
    trends.trend = 'ON_ALERT';

    api = await start();
    admin = await api.signInAs(Role.ADMIN);
    student = await api.signInAsStudent('b1', 'ies-a');
    await openPeriodWithCurrentWindow(admin, 'SR-E2E-2');
  });

  afterAll(() => api?.close());

  it('serves the form of the open window', async () => {
    const form = await student.get('/self-reports/form').expect(200);
    matches(selfReportFormResponseSchema, form.body);
    expect(form.body).toMatchObject({
      id: 'form-v1',
      version: 1,
      window: { windowName: 'Current' },
    });
  });

  it('validates the answers and the form version before storing', async () => {
    const invalid = await student
      .post('/self-reports', {
        formId: 'form-v1',
        answers: [{ questionId: 'q-emoji', value: 'NEVER' }],
      })
      .expect(400);
    matches(validationErrorSchema, invalid.body);

    const replaced = await student
      .post('/self-reports', { ...body, formId: 'form-v0' })
      .expect(409);
    matches(conflictErrorSchema, replaced.body);
    expect(reports.reports).toEqual([]);
  });

  it('stores the submission once and then shows its result', async () => {
    await student
      .get('/self-reports/availability')
      .expect(200)
      .expect(({ body: availability }) => {
        expect(availability).toMatchObject({
          status: 'AVAILABLE',
          submission: null,
        });
      });

    const created = await student.post('/self-reports', body).expect(201);
    matches(selfReportResponseSchema, created.body);
    expect(created.body).toMatchObject({
      iesId: 'ies-a',
      beneficiaryId: 'b1',
      windowName: 'Current',
      trend: 'ON_ALERT',
    });
    reportId = (created.body as { id: string }).id;

    const availability = await student
      .get('/self-reports/availability')
      .expect(200);
    matches(selfReportAvailabilityResponseSchema, availability.body);
    expect(availability.body).toMatchObject({
      status: 'ALREADY_SUBMITTED',
      submission: { id: reportId, trend: 'ON_ALERT' },
    });

    const duplicate = await student.post('/self-reports', body).expect(409);
    matches(conflictErrorSchema, duplicate.body);
    const formAgain = await student.get('/self-reports/form').expect(409);
    matches(conflictErrorSchema, formAgain.body);

    const own = await student.get(`/self-reports/${reportId}`).expect(200);
    matches(selfReportResponseSchema, own.body);
    expect((own.body as { answers: unknown }).answers).toEqual(body.answers);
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

  it('withholds the answers from an operator of the IES (provisional)', async () => {
    const operatorA = await api.signInAs(Role.IES_OPERATOR, 'ies-a');
    const detail = await operatorA.get(`/self-reports/${reportId}`).expect(200);
    matches(selfReportResponseSchema, detail.body);
    expect(detail.body).toMatchObject({ trend: 'ON_ALERT', answers: null });
  });

  it('withholds the answers from the Secretariat (provisional)', async () => {
    const supervisor = await api.signInAs(Role.SUPERVISOR);
    for (const session of [admin, supervisor]) {
      const detail = await session.get(`/self-reports/${reportId}`).expect(200);
      matches(selfReportResponseSchema, detail.body);
      expect(detail.body).toMatchObject({ trend: 'ON_ALERT', answers: null });
    }
  });

  it('isolates a student by its IES as well as its id', async () => {
    const sameIdOtherIes = await api.signInAsStudent('b1', 'ies-b');
    const notFound = await sameIdOtherIes
      .get(`/self-reports/${reportId}`)
      .expect(404);
    matches(notFoundErrorSchema, notFound.body);
    const list = await sameIdOtherIes.get('/self-reports').expect(200);
    expect((list.body as { meta: { total: number } }).meta.total).toBe(0);

    const override = await student.get('/self-reports?iesId=ies-b').expect(200);
    expect((override.body as { meta: { total: number } }).meta.total).toBe(0);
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

  it('lists every IES for the Secretariat without answers', async () => {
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
});
