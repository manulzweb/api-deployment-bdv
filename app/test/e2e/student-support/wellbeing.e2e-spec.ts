import { RiskDao } from '../../../src/modules/risk/dao/risk.dao.js';
import { PolicyDao } from '../../../src/modules/risk/dao/policy.dao.js';
import { InMemoryRiskDao } from '../../fakes/in-memory-risk.js';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  BeneficiaryStatus,
  Role,
  TrackingRecordStatus,
} from '../../../src/common/enums/index.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { AcademicTrackingModule } from '../../../src/modules/academic-tracking/academic-tracking.module.js';
import { EffectiveGradingModelDao } from '../../../src/modules/academic-tracking/dao/effective-grading-model.dao.js';
import { CutoffGradeDao } from '../../../src/modules/academic-tracking/dao/cutoff-grade.dao.js';
import { TrackingConsolidatedDao } from '../../../src/modules/academic-tracking/dao/tracking-consolidated.dao.js';
import { TrackingGenerationDao } from '../../../src/modules/academic-tracking/dao/tracking-generation.dao.js';
import { TrackingRecordDao } from '../../../src/modules/academic-tracking/dao/tracking-record.dao.js';
import { ClosedPeriodDao } from '../../../src/modules/grading-models/dao/closed-period.dao.js';
import { GradingModelAssignmentDao } from '../../../src/modules/grading-models/dao/grading-model-assignment.dao.js';
import { GradingModelDao } from '../../../src/modules/grading-models/dao/grading-model.dao.js';
import { GradingModelsModule } from '../../../src/modules/grading-models/grading-models.module.js';
import { ProgramBeneficiaryDao } from '../../../src/modules/programs/dao/program-beneficiary.dao.js';
import { ProgramDao } from '../../../src/modules/programs/dao/program.dao.js';
import { ProgramsService } from '../../../src/modules/programs/programs.service.js';
import { WellbeingIndicatorDao } from '../../../src/modules/wellbeing/dao/wellbeing-indicator.dao.js';
import { WellbeingModule } from '../../../src/modules/wellbeing/wellbeing.module.js';
import {
  InMemoryClosedPeriodDao,
  InMemoryGradingModelAssignmentDao,
  InMemoryGradingModelDao,
} from '../../fakes/in-memory-grading-models.js';
import {
  FakeProgramBeneficiaryDao,
  InMemoryProgramDao,
} from '../../fakes/in-memory-programs.js';
import {
  InMemoryEffectiveGradingModelDao,
  InMemoryTrackingRecordDao,
} from '../../fakes/in-memory-tracking.js';
import { InMemoryWellbeingIndicatorDao } from '../../fakes/in-memory-wellbeing.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../fakes/recording-ports.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

const transactions = new FakeTenantTransactionRunner();
const audit = new RecordingAuditLogger();
const trackingDao = new InMemoryTrackingRecordDao();
const riskDao = new InMemoryRiskDao(trackingDao);
const wellbeingDao = new InMemoryWellbeingIndicatorDao(trackingDao);

const SENSITIVE_NOTE = 'Mentions anxiety before exams';

@Global()
@Module({
  providers: [{ provide: TenantTransactionRunner, useValue: transactions }],
  exports: [TenantTransactionRunner],
})
class InMemoryTenantTransactionModule {}

interface IndicatorBody {
  id: string;
  scale: string | null;
  value: string | number;
  notes: string | null;
  registeredById: string | null;
}

interface PageBody {
  data: IndicatorBody[];
  meta: { total: number; page: number; limit: number; hasNext: boolean };
}

describe('Wellbeing indicators (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let supervisor: ApiSession;
  let operatorA: ApiSession;
  let operatorB: ApiSession;
  let student: ApiSession;
  let iesAId: string;
  let periodId: string;
  let recordId: string;
  let recordRoute: string;
  const beneficiaryId = 'ben-wellbeing-a';

  beforeAll(async () => {
    api = await TestApi.start(
      [
        ConfigModule.forRoot({ isGlobal: true }),
        InMemoryTenantTransactionModule,
        GradingModelsModule,
        AcademicTrackingModule,
        WellbeingModule,
      ],
      (builder) =>
        builder
          .overrideProvider(PolicyDao)
          .useValue(riskDao.policies)
          .overrideProvider(RiskDao)
          .useValue(riskDao)
          .overrideProvider(AuditLogger)
          .useValue(audit)
          .overrideProvider(TrackingRecordDao)
          .useValue(trackingDao)
          .overrideProvider(TrackingGenerationDao)
          .useValue(trackingDao)
          .overrideProvider(CutoffGradeDao)
          .useValue(trackingDao)
          .overrideProvider(TrackingConsolidatedDao)
          .useValue(trackingDao)
          .overrideProvider(WellbeingIndicatorDao)
          .useValue(wellbeingDao)
          .overrideProvider(EffectiveGradingModelDao)
          .useClass(InMemoryEffectiveGradingModelDao)
          .overrideProvider(GradingModelDao)
          .useClass(InMemoryGradingModelDao)
          .overrideProvider(GradingModelAssignmentDao)
          .useClass(InMemoryGradingModelAssignmentDao)
          .overrideProvider(ClosedPeriodDao)
          .useClass(InMemoryClosedPeriodDao)
          .overrideProvider(ProgramsService)
          .useValue({ findReference: async () => null })
          .overrideProvider(ProgramDao)
          .useClass(InMemoryProgramDao)
          .overrideProvider(ProgramBeneficiaryDao)
          .useClass(FakeProgramBeneficiaryDao),
    );

    admin = await api.signInAs(Role.ADMIN);
    supervisor = await api.signInAs(Role.SUPERVISOR);
    iesAId = (
      (
        await admin
          .post('/ies', {
            name: 'Wellbeing University A',
            taxId: '900222333-1',
          })
          .expect(201)
      ).body as { id: string }
    ).id;
    const iesBId = (
      (
        await admin
          .post('/ies', {
            name: 'Wellbeing University B',
            taxId: '900222333-2',
          })
          .expect(201)
      ).body as { id: string }
    ).id;
    operatorA = await api.signInAs(Role.IES_OPERATOR, iesAId);
    operatorB = await api.signInAs(Role.IES_OPERATOR, iesBId);
    student = await api.signInAsStudent(beneficiaryId, iesAId);

    periodId = (
      (
        await admin
          .post('/academic-periods', {
            code: 'WB-2027-1',
            startDate: '2027-01-15',
            endDate: '2027-06-30',
            gradeDeadline: '2027-07-15',
          })
          .expect(201)
      ).body as { id: string }
    ).id;

    trackingDao.seedBeneficiary({
      id: beneficiaryId,
      iesId: iesAId,
      programId: 'prog-a',
      currentSemester: 2,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Test Student A',
      documentNumber: 'WB-DOC-A',
      programName: 'Systems',
    });
  });

  beforeEach(async () => {
    const existing = await trackingDao.findByBeneficiaryAndPeriod(
      iesAId,
      beneficiaryId,
      periodId,
    );
    const bundle =
      existing ??
      (await trackingDao.create({
        iesId: iesAId,
        beneficiaryId,
        periodId,
        programId: 'prog-a',
        semester: 2,
        versionId: 'version-a',
      }));
    recordId = bundle.record.id;
    recordRoute = `/tracking-records/${recordId}/wellbeing-indicators`;
    await trackingDao.updateStatus(iesAId, recordId, {
      status: TrackingRecordStatus.OPEN,
    });
  });

  afterAll(() => api?.close());

  const register = (session: ApiSession, body: object) =>
    session.post(recordRoute, body);

  it('limits scheduling to administrators and shows the interval to the operator', async () => {
    const path = `/tracking-records/${recordId}/wellbeing-frequency`;
    const dto = { months: 2, reason: 'Bi-monthly review' };
    await operatorA.patch(path, dto).expect(403);
    await admin.patch(path, { ...dto, months: 0 }).expect(400);
    await admin.patch(path, dto).expect(200);
    const result = await operatorA.get(path).expect(200);
    expect(result.body).toMatchObject({ months: 2, cycle: 1 });
    await operatorB.get(path).expect(404);
  });

  it('requires authentication on every route (401)', async () => {
    const anonymous = api.anonymous();
    await anonymous.get(recordRoute).expect(401);
    await anonymous.post(recordRoute, {}).expect(401);
    await anonymous.get(`${recordRoute}/any`).expect(401);
    await anonymous.patch(`${recordRoute}/any`, {}).expect(401);
    await anonymous
      .get(`/beneficiaries/${beneficiaryId}/wellbeing-indicators`)
      .expect(401);
  });

  it('refuses roles without the wellbeing permissions (403), even with reports:view', async () => {
    const body = {
      dimension: 'WELLBEING',
      indicator: 'PHYSICAL_HEALTH',
      scale: 'LEVEL',
      value: 'LOW',
    };
    // The student and the supervisor hold reports:view; it does not reach wellbeing.
    await student.get(recordRoute).expect(403);
    await student
      .get(`/beneficiaries/${beneficiaryId}/wellbeing-indicators`)
      .expect(403);
    await student.post(recordRoute, body).expect(403);
    await supervisor.get(recordRoute).expect(403);
    await supervisor.post(recordRoute, body).expect(403);
    // The Admin reviews but does not register.
    await admin.post(recordRoute, body).expect(403);
    await admin.get(recordRoute).expect(200);
  });

  it('registers an indicator with Location, reads it back and refuses the duplicate (409)', async () => {
    const created = await register(operatorA, {
      dimension: 'WELLBEING',
      indicator: 'EMOTIONAL_SOCIAL',
      scale: 'NUMERIC',
      value: 4,
      notes: SENSITIVE_NOTE,
    }).expect(201);
    const body = created.body as IndicatorBody;
    expect(body).toMatchObject({
      scale: 'NUMERIC',
      value: 4,
      notes: SENSITIVE_NOTE,
    });
    expect(created.headers.location).toBe(`/api/v1${recordRoute}/${body.id}`);

    const read = await operatorA.get(`${recordRoute}/${body.id}`).expect(200);
    expect(read.body).toEqual(body);

    await register(operatorA, {
      dimension: 'WELLBEING',
      indicator: 'EMOTIONAL_SOCIAL',
      scale: 'LEVEL',
      value: 'HIGH',
    }).expect(409);

    const entry = audit.entries.find((item) => item.entityId === body.id);
    expect(entry).toMatchObject({ action: 'CREATE', studentId: beneficiaryId });
    expect(JSON.stringify(audit.entries)).not.toContain(SENSITIVE_NOTE);
  });

  it.each([
    ['an extra field', { riskLevel: 'HIGH' }],
    ['a decimal', { scale: 'NUMERIC', value: 2.5 }],
    ['a number as text', { scale: 'NUMERIC', value: '2' }],
    ['a value out of range', { scale: 'NUMERIC', value: 9 }],
    ['an indicator of the other dimension', { dimension: 'LIFE_PROJECT' }],
    ['control characters in the notes', { notes: 'a\u0000b' }],
    ['a protected field', { updatedById: 'someone' }],
  ])('rejects %s (400)', async (_case, change) => {
    await register(operatorA, {
      dimension: 'WELLBEING',
      indicator: 'PHYSICAL_HEALTH',
      scale: 'LEVEL',
      value: 'LOW',
      ...change,
    }).expect(400);
  });

  it('freezes the schedule after an indicator is recorded', async () => {
    const path = `/tracking-records/${recordId}/wellbeing-frequency`;
    await admin
      .patch(path, { months: 3, reason: 'Quarterly review' })
      .expect(409);
  });

  it('refuses free-text reasons and never echoes rejected sensitive text in the error', async () => {
    const privateText = 'Mentions a psychiatric diagnosis';
    const reasonResponse = await operatorA
      .patch(`${recordRoute}/any-indicator`, {
        notes: null,
        reason: privateText,
      })
      .expect(400);
    expect(JSON.stringify(reasonResponse.body)).not.toContain(privateText);

    for (const notes of [
      `${privateText}\u0000`,
      `${privateText} ${'x'.repeat(1000)}`,
    ]) {
      const response = await register(operatorA, {
        dimension: 'WELLBEING',
        indicator: 'PHYSICAL_HEALTH',
        scale: 'LEVEL',
        value: 'LOW',
        notes,
      }).expect(400);
      expect(JSON.stringify(response.body)).not.toContain(privateText);
    }
  });

  it('isolates the IES: another operator gets 404 on every route of the record', async () => {
    const created = await register(operatorA, {
      dimension: 'LIFE_PROJECT',
      indicator: 'GOALS_MOTIVATION',
      scale: 'LEVEL',
      value: 'MEDIUM',
    }).expect(201);
    const id = (created.body as IndicatorBody).id;

    await operatorB.get(recordRoute).expect(404);
    await operatorB.get(`${recordRoute}/${id}`).expect(404);
    await operatorB.patch(`${recordRoute}/${id}`, { notes: null }).expect(404);
    await operatorB
      .post(recordRoute, {
        dimension: 'LIFE_PROJECT',
        indicator: 'ACTION_PLAN',
        scale: 'LEVEL',
        value: 'LOW',
      })
      .expect(404);
    await operatorB
      .get(`/beneficiaries/${beneficiaryId}/wellbeing-indicators`)
      .expect(404);
    await operatorA
      .get(`/tracking-records/unknown/wellbeing-indicators`)
      .expect(404);
  });

  it('corrects a value with a reason and keeps the previous one in the audit log', async () => {
    const created = await register(operatorA, {
      dimension: 'LIFE_PROJECT',
      indicator: 'ACTION_PLAN',
      scale: 'LEVEL',
      value: 'LOW',
      notes: SENSITIVE_NOTE,
    }).expect(201);
    const id = (created.body as IndicatorBody).id;

    const corrected = await operatorA
      .patch(`${recordRoute}/${id}`, {
        scale: 'LEVEL',
        value: 'HIGH',
        reason: 'UPDATED_ASSESSMENT',
      })
      .expect(200);
    expect(corrected.body).toMatchObject({
      value: 'HIGH',
      notes: SENSITIVE_NOTE,
    });

    const entry = audit.entries.findLast((item) => item.entityId === id);
    expect(entry).toMatchObject({
      action: 'UPDATE',
      reason: 'UPDATED_ASSESSMENT',
      oldValue: { value: 'LOW' },
      newValue: { value: 'HIGH' },
    });

    await operatorA
      .patch(`${recordRoute}/${id}`, { value: 'HIGH' })
      .expect(400);
    await operatorA
      .patch(`${recordRoute}/${id}`, {
        notes: null,
        indicator: 'GOALS_MOTIVATION',
      })
      .expect(400);
  });

  it('refuses writes on a record that is not editable (409) but still reads it', async () => {
    await trackingDao.updateStatus(iesAId, recordId, {
      status: TrackingRecordStatus.CLOSED,
    });
    await register(operatorA, {
      dimension: 'WELLBEING',
      indicator: 'PHYSICAL_HEALTH',
      scale: 'NUMERIC',
      value: 1,
    }).expect(409);
    await operatorA.get(recordRoute).expect(200);
  });

  it('lists the history of the beneficiary with filters and page metadata', async () => {
    const page = await operatorA
      .get(
        `/beneficiaries/${beneficiaryId}/wellbeing-indicators?periodId=${periodId}&dimension=LIFE_PROJECT&limit=1`,
      )
      .expect(200);
    const body = page.body as PageBody;
    expect(body.data).toHaveLength(1);
    expect(body.meta).toMatchObject({
      page: 1,
      limit: 1,
      total: 2,
      hasNext: true,
    });

    await operatorA
      .get(`/beneficiaries/${beneficiaryId}/wellbeing-indicators?limit=500`)
      .expect(400);
    await operatorA
      .get(
        `/beneficiaries/${beneficiaryId}/wellbeing-indicators?from=2027-05-01&to=2027-04-01`,
      )
      .expect(400);
  });

  it('stops answering a JWT once its session is closed (401)', async () => {
    const email = 'wellbeing-revoked@example.com';
    await api.createUser(email, Role.IES_OPERATOR, iesAId);
    const login = await api.logIn(email).expect(200);
    const cookie = login.headers['set-cookie'];
    const refresh = await api
      .request()
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookie)
      .expect(200);
    const token = (refresh.body as { token: string }).token;
    const withToken = () =>
      api
        .request()
        .get(`/api/v1${recordRoute}`)
        .set('Authorization', `Bearer ${token}`);

    await withToken().expect(200);
    await api
      .request()
      .post('/api/v1/auth/logout')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', cookie)
      .expect(204);
    await withToken().expect(401);
  });
});
