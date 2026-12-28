import { Module } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EvidenceStatus, Role } from '../../../src/common/enums/index.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { ActivityCatalogController } from '../../../src/modules/condonation-plans/activity-catalog.controller.js';
import { CondonationPlansController } from '../../../src/modules/condonation-plans/condonation-plans.controller.js';
import { ActivityCatalogDao } from '../../../src/modules/condonation-plans/dao/activity-catalog.dao.js';
import { ActivityExecutionDao } from '../../../src/modules/condonation-plans/dao/activity-execution.dao.js';
import { CondonationPlanDao } from '../../../src/modules/condonation-plans/dao/condonation-plan.dao.js';
import { PlanVersionDao } from '../../../src/modules/condonation-plans/dao/plan-version.dao.js';
import { PeriodDirectory } from '../../../src/modules/condonation-plans/period-directory.js';
import { PlanExecutionController } from '../../../src/modules/condonation-plans/plan-execution.controller.js';
import { ClosureDao } from '../../../src/modules/condonation-plans/dao/closure.dao.js';
import { ClosureService } from '../../../src/modules/condonation-plans/services/closure.service.js';
import { PlanWorkflowController } from '../../../src/modules/condonation-plans/plan-workflow.controller.js';
import { activityCatalogListResponseSchema } from '../../../src/modules/condonation-plans/schemas/activity-catalog-response.schema.js';
import { executionResponseSchema } from '../../../src/modules/condonation-plans/schemas/execution-response.schema.js';
import {
  planDetailResponseSchema,
  planListResponseSchema,
} from '../../../src/modules/condonation-plans/schemas/plan-response.schema.js';
import { planVersionListResponseSchema } from '../../../src/modules/condonation-plans/schemas/plan-version-response.schema.js';
import { ActivityCatalogService } from '../../../src/modules/condonation-plans/services/activity-catalog.service.js';
import { CondonationPlansService } from '../../../src/modules/condonation-plans/services/condonation-plans.service.js';
import { PlanAccessService } from '../../../src/modules/condonation-plans/services/plan-access.service.js';
import { PlanExecutionsService } from '../../../src/modules/condonation-plans/services/plan-executions.service.js';
import { PlanWorkflowService } from '../../../src/modules/condonation-plans/services/plan-workflow.service.js';
import {
  FakePeriodDirectory,
  InMemoryActivityCatalogDao,
  InMemoryActivityExecutionDao,
  InMemoryCondonationPlanDao,
  InMemoryPlanStore,
  InMemoryPlanVersionDao,
} from '../../fakes/condonation-plan-fakes.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../fakes/recording-ports.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

const IES = 'ies-a';
const OTHER_IES = 'ies-b';
const STUDENT = 'student-1';
const OTHER_STUDENT = 'student-2';

const store = new InMemoryPlanStore();
store.beneficiaries.set(STUDENT, IES);
store.beneficiaries.set(OTHER_STUDENT, IES);
const audit = new RecordingAuditLogger();

/**
 * The same routes as CondonationPlansModule, with the DAOs and the tenant
 * runner in memory: e2e exercises HTTP, permissions, scope and the F9 flow
 * without Postgres.
 */
@Module({
  controllers: [
    ActivityCatalogController,
    CondonationPlansController,
    PlanWorkflowController,
    PlanExecutionController,
  ],
  providers: [
    ClosureService,
    { provide: ClosureDao, useValue: { find: async () => null } },
    ActivityCatalogService,
    CondonationPlansService,
    PlanAccessService,
    PlanWorkflowService,
    PlanExecutionsService,
    {
      provide: CondonationPlanDao,
      useValue: new InMemoryCondonationPlanDao(store),
    },
    { provide: PlanVersionDao, useValue: new InMemoryPlanVersionDao(store) },
    {
      provide: ActivityExecutionDao,
      useValue: new InMemoryActivityExecutionDao(store),
    },
    { provide: ActivityCatalogDao, useValue: new InMemoryActivityCatalogDao() },
    { provide: PeriodDirectory, useValue: new FakePeriodDirectory() },
    {
      provide: TenantTransactionRunner,
      useValue: new FakeTenantTransactionRunner(),
    },
  ],
})
class InMemoryCondonationPlansModule {}

const planBody = (overrides: object = {}) => ({
  beneficiaryId: STUDENT,
  periodId: 'period-1',
  modality: 'Social service',
  year: 2026,
  durationValue: 12,
  durationUnit: 'WEEKS',
  startDate: '2026-08-01',
  endDate: '2026-11-30',
  activities: [
    { catalogItemId: 'activity-volunteering', committedHours: 30 },
    {
      catalogItemId: 'activity-other',
      description: 'Community radio',
      committedHours: 10,
    },
  ],
  ...overrides,
});

describe('Condonation plans (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let supervisor: ApiSession;
  let operator: ApiSession;
  let otherOperator: ApiSession;
  let student: ApiSession;
  let otherStudent: ApiSession;

  beforeAll(async () => {
    api = await TestApi.start([InMemoryCondonationPlansModule], (builder) =>
      builder.overrideProvider(AuditLogger).useValue(audit),
    );
    admin = await api.signInAs(Role.ADMIN);
    supervisor = await api.signInAs(Role.SUPERVISOR);
    operator = await api.signInAs(Role.IES_OPERATOR, IES);
    otherOperator = await api.signInAs(Role.IES_OPERATOR, OTHER_IES);
    student = await api.signInAs(Role.STUDENT, IES, STUDENT);
    otherStudent = await api.signInAs(Role.STUDENT, IES, OTHER_STUDENT);
  });

  afterAll(() => api?.close());

  const createPlan = async (overrides: object = {}) => {
    const response = await operator
      .post('/condonation-plans', planBody(overrides))
      .expect(201);
    return planDetailResponseSchema.parse(response.body);
  };

  describe('access', () => {
    it('answers 401 without a session', async () => {
      await api.anonymous().get('/condonation-plans').expect(401);
    });

    it('lists the active catalog for every role, "Other" last', async () => {
      for (const session of [admin, supervisor, operator, student]) {
        const response = await session
          .get('/condonation-plans/activity-catalog')
          .expect(200);
        const page = activityCatalogListResponseSchema.parse(response.body);
        expect(page.data.map((item) => item.id)).toEqual([
          'activity-tutoring',
          'activity-volunteering',
          'activity-other',
        ]);
      }
    });

    it('answers 403 when the Secretariat or a student tries to create a plan', async () => {
      await student.post('/condonation-plans', planBody()).expect(403);
      await admin.post('/condonation-plans', planBody()).expect(403);
      await supervisor.post('/condonation-plans', planBody()).expect(403);
    });

    it('answers 404 to an operator of another IES', async () => {
      await otherOperator.post('/condonation-plans', planBody()).expect(404);
    });

    it('validates the body with a 400', async () => {
      await operator
        .post('/condonation-plans', planBody({ endDate: '2026-07-01' }))
        .expect(400);
      await operator
        .post(
          '/condonation-plans',
          planBody({
            activities: [
              { catalogItemId: 'activity-other', committedHours: 5 },
            ],
          }),
        )
        .expect(400);
    });
  });

  describe('functional design F9, from proposal to evaluation', () => {
    it('runs the whole flow with its rules', async () => {
      // 1-2. Create: DRAFT, intensity from the committed hours, Location.
      const response = await operator
        .post('/condonation-plans', planBody())
        .expect(201);
      const plan = planDetailResponseSchema.parse(response.body);
      expect(response.headers['location']).toBe(
        `/api/v1/condonation-plans/${plan.id}`,
      );
      expect(plan).toMatchObject({
        status: 'DRAFT',
        isLocked: false,
        intensityHours: 40,
        progress: { completedHours: 0, totalIntensityHours: 40 },
        evidenceCounts: { PENDING: 0, ACCEPTED: 0, REJECTED: 0 },
      });

      // 3. Only the operator sends it to review; that locks it.
      await student.post(`/condonation-plans/${plan.id}/submit`).expect(403);
      const inReview = await operator
        .post(`/condonation-plans/${plan.id}/submit`)
        .expect(200);
      expect(inReview.body).toMatchObject({
        status: 'IN_REVIEW',
        isLocked: true,
      });
      await operator
        .patch(`/condonation-plans/${plan.id}`, { modality: 'Changed' })
        .expect(409);

      // 4-5. A rejection needs observations and reopens the plan.
      await supervisor
        .post(`/condonation-plans/${plan.id}/review`, { decision: 'REJECT' })
        .expect(400);
      await operator
        .post(`/condonation-plans/${plan.id}/review`, { decision: 'APPROVE' })
        .expect(403);
      const rejected = await supervisor
        .post(`/condonation-plans/${plan.id}/review`, {
          decision: 'REJECT',
          observations: 'Extend the end date.',
        })
        .expect(200);
      expect(rejected.body).toMatchObject({
        status: 'REJECTED',
        isLocked: false,
        reviewNotes: 'Extend the end date.',
      });

      // The operator returns it to the student, who only then sees it.
      const path = `/condonation-plans/${plan.id}`;
      expect((await student.get(path).expect(200)).body).toMatchObject({
        status: 'IN_REVIEW',
        isLocked: true,
        reviewNotes: null,
      });
      const note = { observations: 'Check the uploaded file.' };
      await student.post(`${path}/return`, note).expect(403);
      await supervisor.post(`${path}/return`, note).expect(403);
      await otherOperator.post(`${path}/return`, note).expect(404);
      await operator.post(`${path}/return`, {}).expect(400);
      await student.post(`${path}/submit-correction`, note).expect(409);
      await operator.post(`${path}/return`, note).expect(200);
      expect((await student.get(path).expect(200)).body).toMatchObject({
        status: 'RETURNED',
        reviewNotes: 'Check the uploaded file.',
      });
      await operator.post(`${path}/submit-correction`, note).expect(403);
      await otherStudent.post(`${path}/submit-correction`, note).expect(404);
      const corrected = await student
        .post(`${path}/submit-correction`, { observations: 'New file sent.' })
        .expect(200);
      expect(corrected.body).toMatchObject({
        status: 'CORRECTED',
        reviewNotes: 'New file sent.',
      });

      await student.patch(path, { endDate: '2026-12-15' }).expect(403);
      await operator
        .patch(`/condonation-plans/${plan.id}`, { endDate: '2026-12-15' })
        .expect(200);
      const resubmitted = await operator
        .post(`/condonation-plans/${plan.id}/submit`)
        .expect(200);
      expect(resubmitted.body).toMatchObject({
        status: 'IN_REVIEW',
        version: 2,
      });

      const versions = planVersionListResponseSchema.parse(
        (await admin.get(`/condonation-plans/${plan.id}/versions`).expect(200))
          .body,
      );
      expect(versions.data).toMatchObject([
        { version: 2, status: 'IN_REVIEW' },
        { version: 1, status: 'REJECTED', comment: 'Extend the end date.' },
      ]);
      await student.get(`/condonation-plans/${plan.id}/versions`).expect(403);

      const approved = await admin
        .post(`/condonation-plans/${plan.id}/review`, { decision: 'APPROVE' })
        .expect(200);
      expect(approved.body).toMatchObject({
        status: 'APPROVED',
        isLocked: true,
      });

      // 6. The student records an activity: the plan starts running.
      const activityId = plan.activities[0]?.id;
      const execution = executionResponseSchema.parse(
        (
          await student
            .post(`/condonation-plans/${plan.id}/activities`, {
              planActivityId: activityId,
              executedOn: '2026-09-10',
              hours: 30,
              description: 'Reading club',
            })
            .expect(201)
        ).body,
      );
      expect(execution.progress).toEqual({
        completedHours: 30,
        totalIntensityHours: 40,
        completionPercentage: 75,
      });
      await operator
        .post(`/condonation-plans/${plan.id}/activities`, {
          planActivityId: activityId,
          executedOn: '2026-09-11',
          hours: 5,
          description: 'Second session',
        })
        .expect(201);

      store.evidences.push({ planId: plan.id, status: EvidenceStatus.PENDING });
      const running = await student
        .get(`/condonation-plans/${plan.id}`)
        .expect(200);
      expect(running.body).toMatchObject({
        status: 'IN_PROGRESS',
        progress: { completedHours: 35, completionPercentage: 87.5 },
        evidenceCounts: { PENDING: 1, ACCEPTED: 0, REJECTED: 0 },
      });

      // 7. The report closes the recording.
      await operator
        .post(`/condonation-plans/${plan.id}/submit-report`)
        .expect(200);
      await student
        .post(`/condonation-plans/${plan.id}/activities`, {
          planActivityId: activityId,
          executedOn: '2026-09-12',
          hours: 1,
          description: 'Late',
        })
        .expect(409);

      // 8. The evaluation sets the semaphore.
      await operator
        .post(`/condonation-plans/${plan.id}/evaluate`, { result: 'COMPLETED' })
        .expect(403);
      const evaluated = await supervisor
        .post(`/condonation-plans/${plan.id}/evaluate`, {
          result: 'NOT_COMPLETED',
          observations: 'Hours below the commitment.',
        })
        .expect(200);
      expect(evaluated.body).toMatchObject({
        status: 'NOT_COMPLETED',
        trafficLight: 'RED',
      });

      expect(
        audit.entries
          .filter((entry) => entry.entityId === plan.id)
          .map((entry) => entry.action),
      ).toEqual([
        'CREATE',
        'STATUS_CHANGE',
        'STATUS_CHANGE',
        'STATUS_CHANGE',
        'STATUS_CHANGE',
        'UPDATE',
        'STATUS_CHANGE',
        'STATUS_CHANGE',
        'STATUS_CHANGE',
        'STATUS_CHANGE',
        'STATUS_CHANGE',
      ]);
    });

    it('refuses a plan whose dates overlap an active one with a 409', async () => {
      const first = await createPlan({
        startDate: '2028-01-01',
        endDate: '2028-06-30',
      });
      await operator.post(`/condonation-plans/${first.id}/submit`).expect(200);

      await operator
        .post(
          '/condonation-plans',
          planBody({ startDate: '2028-06-30', endDate: '2028-12-31' }),
        )
        .expect(409);
    });
  });

  describe('scope', () => {
    it('hides the plans of other students and other IES with a 404', async () => {
      const plan = await createPlan({
        startDate: '2030-01-01',
        endDate: '2030-06-30',
      });

      await student.get(`/condonation-plans/${plan.id}`).expect(200);
      const closePath = `/condonation-plans/${plan.id}/close`;
      const confirmation = {
        reason: 'Program review',
        requirementsVerified: true,
      };
      await student.post(closePath, confirmation).expect(403);
      await supervisor.post(closePath, confirmation).expect(403);
      await admin
        .post(closePath, { reason: 'Pending verification' })
        .expect(400);
      await admin.post(closePath, confirmation).expect(409);
      await otherOperator
        .get(`/condonation-plans/${plan.id}/closure`)
        .expect(404);
      const differentInstitution = await api.signInAs(
        Role.STUDENT,
        'other-institution',
        STUDENT,
      );
      const scoped = await differentInstitution
        .get('/condonation-plans')
        .expect(200);
      expect(planListResponseSchema.parse(scoped.body).meta.total).toBe(0);
      await otherStudent.get(`/condonation-plans/${plan.id}`).expect(404);
      await otherOperator.get(`/condonation-plans/${plan.id}`).expect(404);
      await otherStudent
        .patch(`/condonation-plans/${plan.id}`, { modality: 'Mine now' })
        .expect(403);
    });

    it('limits the list to the user scope', async () => {
      const own = planListResponseSchema.parse(
        (await otherStudent.get('/condonation-plans').expect(200)).body,
      );
      expect(own.meta.total).toBe(0);

      const ies = planListResponseSchema.parse(
        (await otherOperator.get('/condonation-plans').expect(200)).body,
      );
      expect(ies.meta.total).toBe(0);

      const all = planListResponseSchema.parse(
        (await supervisor.get('/condonation-plans?status=DRAFT').expect(200))
          .body,
      );
      expect(all.data.every((plan) => plan.status === 'DRAFT')).toBe(true);
    });
  });
});
