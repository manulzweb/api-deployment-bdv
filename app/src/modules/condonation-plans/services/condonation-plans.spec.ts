import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AuthorizationModule } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  adminUser,
  operatorOf,
  studentOf,
  supervisorUser,
} from '../../../../test/support/users.js';
import {
  FakePeriodDirectory,
  InMemoryActivityCatalogDao,
  InMemoryActivityExecutionDao,
  InMemoryCondonationPlanDao,
  InMemoryPlanStore,
  InMemoryPlanVersionDao,
} from '../../../../test/support/condonation-plan-fakes.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../../../test/support/recording-ports.js';
import {
  CondonationPlanStatus as Status,
  DurationUnit,
  EvidenceStatus,
  PlanReviewDecision,
  TrafficLight,
} from '../../../common/enums/index.js';
import { AccessPolicy } from '../../../common/guards/access.policy.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import { ScopeService } from '../../auth/index.js';
import { ActivityCatalogDao } from '../dao/activity-catalog.dao.js';
import { ActivityExecutionDao } from '../dao/activity-execution.dao.js';
import { CondonationPlanDao } from '../dao/condonation-plan.dao.js';
import { PlanVersionDao } from '../dao/plan-version.dao.js';
import type { CreatePlanDto } from '../dto/create-plan.dto.js';
import { PeriodDirectory } from '../period-directory.js';
import { CondonationPlansService } from './condonation-plans.service.js';
import { PlanAccessService } from './plan-access.service.js';
import { PlanExecutionsService } from './plan-executions.service.js';
import { PlanWorkflowService } from './plan-workflow.service.js';

const IES = 'ies-a';
const OTHER_IES = 'ies-b';
const STUDENT = 'student-1';
const operator = operatorOf(IES);
const student = studentOf(IES);

const planDto = (overrides: Partial<CreatePlanDto> = {}): CreatePlanDto => ({
  beneficiaryId: STUDENT,
  periodId: 'period-1',
  modality: 'Social service',
  year: 2026,
  durationValue: 12,
  durationUnit: DurationUnit.WEEKS,
  startDate: '2026-08-01',
  endDate: '2026-11-30',
  activities: [
    { catalogItemId: 'activity-volunteering', committedHours: 30 },
    {
      catalogItemId: 'activity-other',
      description: 'Community radio',
      committedHours: 10.5,
    },
  ],
  ...overrides,
});

describe('Condonation plans (HU-15)', () => {
  let store: InMemoryPlanStore;
  let audit: RecordingAuditLogger;
  let plans: CondonationPlansService;
  let workflow: PlanWorkflowService;
  let executions: PlanExecutionsService;

  beforeEach(async () => {
    store = new InMemoryPlanStore();
    store.beneficiaries.set(STUDENT, IES);
    store.beneficiaries.set('student-2', IES);
    store.beneficiaries.set('student-b', OTHER_IES);
    audit = new RecordingAuditLogger();

    const moduleRef = await Test.createTestingModule({
      imports: [AuthorizationModule.forRoot()],
      providers: [
        AccessPolicy,
        ScopeService,
        CondonationPlansService,
        PlanAccessService,
        PlanWorkflowService,
        PlanExecutionsService,
        {
          provide: CondonationPlanDao,
          useValue: new InMemoryCondonationPlanDao(store),
        },
        {
          provide: PlanVersionDao,
          useValue: new InMemoryPlanVersionDao(store),
        },
        {
          provide: ActivityExecutionDao,
          useValue: new InMemoryActivityExecutionDao(store),
        },
        {
          provide: ActivityCatalogDao,
          useValue: new InMemoryActivityCatalogDao(),
        },
        { provide: PeriodDirectory, useValue: new FakePeriodDirectory() },
        {
          provide: TenantTransactionRunner,
          useValue: new FakeTenantTransactionRunner(),
        },
        { provide: AuditLogger, useValue: audit },
      ],
    }).compile();
    plans = moduleRef.get(CondonationPlansService);
    workflow = moduleRef.get(PlanWorkflowService);
    executions = moduleRef.get(PlanExecutionsService);
  });

  const approvedPlan = async () => {
    const plan = await plans.create(planDto(), operator);
    await workflow.submit(plan.id, operator);
    return workflow.review(
      plan.id,
      { decision: PlanReviewDecision.APPROVE },
      supervisorUser,
    );
  };

  describe('create', () => {
    it('creates a DRAFT plan with the intensity summed from the activities', async () => {
      const plan = await plans.create(planDto(), operator);

      expect(plan).toMatchObject({
        status: Status.DRAFT,
        iesId: IES,
        intensityHours: 40.5,
        version: 1,
        completedHours: 0,
      });
      expect(plan.activities).toHaveLength(2);
      expect(store.lockedBeneficiaries).toEqual([STUDENT]);
      expect(audit.entries).toMatchObject([
        { action: 'CREATE', entity: 'condonation_plan', studentId: STUDENT },
      ]);
    });

    it('hides the other beneficiaries from a student with a 404', async () => {
      await expect(
        plans.create(planDto({ beneficiaryId: 'student-2' }), student),
      ).rejects.toThrow(NotFoundException);
    });

    it('hides a beneficiary of another IES from an operator', async () => {
      await expect(
        plans.create(planDto({ beneficiaryId: 'student-b' }), operator),
      ).rejects.toThrow(NotFoundException);
    });

    it('refuses an unknown beneficiary or period with a 404', async () => {
      await expect(
        plans.create(planDto({ beneficiaryId: 'nobody' }), operator),
      ).rejects.toThrow(NotFoundException);
      await expect(
        plans.create(planDto({ periodId: 'no-period' }), operator),
      ).rejects.toThrow(NotFoundException);
    });

    it('refuses dates out of order and "Other" without description', async () => {
      await expect(
        plans.create(
          planDto({ startDate: '2026-11-30', endDate: '2026-11-30' }),
          operator,
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        plans.create(
          planDto({
            activities: [
              { catalogItemId: 'activity-other', committedHours: 5 },
            ],
          }),
          operator,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('refuses dates that overlap an active plan of the beneficiary', async () => {
      const first = await plans.create(planDto(), operator);
      await workflow.submit(first.id, operator);

      await expect(
        plans.create(
          planDto({ startDate: '2026-11-30', endDate: '2027-02-28' }),
          operator,
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        plans.create(
          planDto({ startDate: '2026-12-01', endDate: '2027-02-28' }),
          operator,
        ),
      ).resolves.toBeDefined();
    });
  });

  describe('proposal phase', () => {
    it('submits a DRAFT, freezes version 1 and locks the plan', async () => {
      const plan = await plans.create(planDto(), operator);
      const submitted = await workflow.submit(plan.id, operator);

      expect(submitted).toMatchObject({ status: Status.IN_REVIEW, version: 1 });
      await expect(
        plans.update(plan.id, { modality: 'Changed' }, operator),
      ).rejects.toThrow(ConflictException);
      expect(store.versions).toMatchObject([
        {
          version: 1,
          status: Status.IN_REVIEW,
          content: { intensityHours: 40.5, modality: 'Social service' },
        },
      ]);
    });

    it('checks the overlap again when the plan is submitted', async () => {
      const first = await plans.create(planDto(), operator);
      const second = await plans.create(planDto(), operator);
      await workflow.submit(first.id, operator);

      await expect(workflow.submit(second.id, operator)).rejects.toThrow(
        ConflictException,
      );
    });

    it('rejects with observations, reopens edition and bumps the version on resubmission', async () => {
      const plan = await plans.create(planDto(), operator);
      await workflow.submit(plan.id, operator);

      const rejected = await workflow.review(
        plan.id,
        { decision: PlanReviewDecision.REJECT, observations: 'Fix the dates.' },
        adminUser,
      );
      expect(rejected).toMatchObject({
        status: Status.REJECTED,
        reviewNotes: 'Fix the dates.',
        rejectionCount: 1,
      });

      const corrected = await plans.update(
        plan.id,
        { endDate: '2026-12-15' },
        operator,
      );
      expect(corrected.endDate).toBe('2026-12-15');

      const resubmitted = await workflow.submit(plan.id, operator);
      expect(resubmitted).toMatchObject({
        status: Status.IN_REVIEW,
        version: 2,
      });

      const history = await plans.findVersions(
        plan.id,
        { page: 1, limit: 20 },
        operator,
      );
      expect(history.data).toMatchObject([
        {
          version: 2,
          status: Status.IN_REVIEW,
          content: { endDate: '2026-12-15' },
        },
        {
          version: 1,
          status: Status.REJECTED,
          comment: 'Fix the dates.',
          content: { endDate: '2026-11-30' },
        },
      ]);
    });

    it('keeps the activity ids unless the correction sends new activities', async () => {
      const plan = await plans.create(planDto(), operator);
      const ids = plan.activities.map((activity) => activity.id);

      const renamed = await plans.update(
        plan.id,
        { modality: 'Tutoring' },
        operator,
      );
      expect(renamed.activities.map((activity) => activity.id)).toEqual(ids);

      const replaced = await plans.update(
        plan.id,
        {
          activities: [
            { catalogItemId: 'activity-tutoring', committedHours: 12 },
          ],
        },
        operator,
      );
      expect(replaced.activities).toHaveLength(1);
      expect(replaced.activities[0]?.id).not.toBe(ids[0]);
      expect(replaced.intensityHours).toBe(12);
    });

    it('refuses a rejection without observations with a 400', async () => {
      const plan = await plans.create(planDto(), operator);
      await workflow.submit(plan.id, operator);

      await expect(
        workflow.review(
          plan.id,
          { decision: PlanReviewDecision.REJECT, observations: '  ' },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('approves with the approver and the date, keeping the plan locked', async () => {
      const approved = await approvedPlan();

      expect(approved).toMatchObject({
        status: Status.APPROVED,
        approvedById: supervisorUser.id,
      });
      expect(approved.approvedAt).toBeInstanceOf(Date);
      expect(store.versions[0]?.status).toBe(Status.APPROVED);
      await expect(
        plans.update(approved.id, { modality: 'Changed' }, operator),
      ).rejects.toThrow(ConflictException);
    });

    it('refuses steps out of the F9 order with a 409', async () => {
      const plan = await plans.create(planDto(), operator);

      await expect(
        workflow.review(
          plan.id,
          { decision: PlanReviewDecision.APPROVE },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);
      await expect(workflow.submitReport(plan.id, operator)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('return to the student', () => {
    const rejectedPlan = async () => {
      const plan = await plans.create(planDto(), operator);
      await workflow.submit(plan.id, operator);
      return workflow.review(
        plan.id,
        { decision: PlanReviewDecision.REJECT, observations: 'Bad file.' },
        adminUser,
      );
    };
    const statusFor = async (status: Status) =>
      (await plans.findAll({ page: 1, limit: 20, status }, student)).meta.total;

    it('hides the rejection from the student until the operator returns it', async () => {
      const { id } = await rejectedPlan();

      const hidden = {
        status: Status.IN_REVIEW,
        reviewNotes: null,
        rejectionCount: 0,
      };
      expect(await plans.findOne(id, student)).toMatchObject(hidden);
      const list = await plans.findAll({ page: 1, limit: 20 }, student);
      expect(list.data).toMatchObject([hidden]);
      expect(await statusFor(Status.IN_REVIEW)).toBe(1);
      expect(await statusFor(Status.REJECTED)).toBe(0);
      expect(await plans.findOne(id, operator)).toMatchObject({
        status: Status.REJECTED,
        reviewNotes: 'Bad file.',
      });

      await workflow.returnToStudent(
        id,
        { observations: 'Upload the signed file.' },
        operator,
      );
      expect(await plans.findOne(id, student)).toMatchObject({
        status: Status.RETURNED,
        reviewNotes: 'Upload the signed file.',
      });
    });

    it('goes back to the operator, who returns it again or sends it to review', async () => {
      const { id } = await rejectedPlan();
      const note = { observations: 'Upload the signed file.' };
      await workflow.returnToStudent(id, note, operator);
      await expect(
        workflow.submitCorrection(id, note, operator),
      ).rejects.toThrow(ForbiddenException);

      const corrected = await workflow.submitCorrection(
        id,
        { observations: 'Uploaded.' },
        student,
      );
      expect(corrected).toMatchObject({
        status: Status.CORRECTED,
        reviewNotes: 'Uploaded.',
      });
      await expect(
        workflow.submitCorrection(id, note, student),
      ).rejects.toThrow(ConflictException);

      await workflow.returnToStudent(id, note, operator);
      await workflow.submitCorrection(id, note, student);
      expect(await workflow.submit(id, operator)).toMatchObject({
        status: Status.IN_REVIEW,
        version: 2,
        rejectionCount: 1,
        reviewNotes: null,
      });
    });

    it('lets the operator correct and send a plan the student never answered', async () => {
      const { id } = await rejectedPlan();
      await workflow.returnToStudent(id, { observations: 'Fix it.' }, operator);

      await plans.update(id, { endDate: '2026-12-15' }, operator);
      expect((await workflow.submit(id, operator)).status).toBe(
        Status.IN_REVIEW,
      );
    });

    it('refuses to return a plan that was not rejected with a 409', async () => {
      const plan = await plans.create(planDto(), operator);
      await expect(
        workflow.returnToStudent(plan.id, { observations: 'x' }, operator),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('execution phase', () => {
    it('moves an APPROVED plan to IN_PROGRESS on the first execution and consolidates the hours', async () => {
      const plan = await approvedPlan();
      const [first, second] = plan.activities;
      if (!first || !second) throw new Error('The plan has two activities.');

      const record = await executions.record(
        plan.id,
        {
          planActivityId: first.id,
          executedOn: '2026-09-10',
          hours: 8.25,
          description: 'Reading club',
        },
        student,
      );
      expect(record.progress).toEqual({
        completedHours: 8.25,
        totalIntensityHours: 40.5,
        completionPercentage: 20.37,
      });
      expect((await plans.findOne(plan.id, operator)).status).toBe(
        Status.IN_PROGRESS,
      );

      const next = await executions.record(
        plan.id,
        {
          planActivityId: second.id,
          executedOn: '2026-09-11',
          hours: 2,
          description: 'Radio show',
        },
        operator,
      );
      expect(next.progress.completedHours).toBe(10.25);
      expect(
        audit.entries.filter(
          (entry) =>
            entry.action === 'STATUS_CHANGE' &&
            entry.reason === 'First activity execution recorded.',
        ),
      ).toHaveLength(1);
    });

    it('refuses executions outside APPROVED or IN_PROGRESS, or of another plan activity', async () => {
      const draft = await plans.create(planDto(), operator);
      const activityId = draft.activities[0]?.id ?? '';
      const execution = {
        planActivityId: activityId,
        executedOn: '2026-09-10',
        hours: 1,
        description: 'Too early',
      };
      await expect(
        executions.record(draft.id, execution, operator),
      ).rejects.toThrow(ConflictException);

      const approved = await approvedPlan();
      await expect(
        executions.record(approved.id, execution, operator),
      ).rejects.toThrow(NotFoundException);
    });

    it('submits the report and evaluates it with its semaphore', async () => {
      const plan = await approvedPlan();
      const activityId = plan.activities[0]?.id ?? '';
      await executions.record(
        plan.id,
        {
          planActivityId: activityId,
          executedOn: '2026-09-10',
          hours: 40.5,
          description: 'Done',
        },
        student,
      );

      const report = await workflow.submitReport(plan.id, operator);
      expect(report.status).toBe(Status.REPORT_SUBMITTED);
      await expect(
        executions.record(
          plan.id,
          {
            planActivityId: activityId,
            executedOn: '2026-09-11',
            hours: 1,
            description: 'Late',
          },
          student,
        ),
      ).rejects.toThrow(ConflictException);

      const evaluated = await workflow.evaluate(
        plan.id,
        { result: Status.PARTIAL, observations: 'Evidence missing.' },
        adminUser,
      );
      expect(evaluated).toMatchObject({
        status: Status.PARTIAL,
        trafficLight: TrafficLight.YELLOW,
        reviewNotes: 'Evidence missing.',
      });
      await expect(
        workflow.evaluate(plan.id, { result: Status.COMPLETED }, adminUser),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('evidence count (read only, HU-16 uploads them)', () => {
    it('counts the evidences linked to the plan by status', async () => {
      const plan = await approvedPlan();
      store.evidences.push(
        { planId: plan.id, status: EvidenceStatus.PENDING },
        { planId: plan.id, status: EvidenceStatus.PENDING },
        { planId: plan.id, status: EvidenceStatus.ACCEPTED },
        { planId: 'another-plan', status: EvidenceStatus.REJECTED },
      );

      const detail = await plans.findOne(plan.id, student);
      expect(detail.evidenceCounts).toEqual({
        [EvidenceStatus.PENDING]: 2,
        [EvidenceStatus.ACCEPTED]: 1,
        [EvidenceStatus.REJECTED]: 0,
      });
    });
  });

  describe('lists and scope', () => {
    it('limits a student to its own plans and an operator to its IES', async () => {
      await plans.create(planDto(), operator);
      await plans.create(
        planDto({
          beneficiaryId: 'student-2',
          startDate: '2027-01-01',
          endDate: '2027-03-01',
        }),
        operator,
      );

      const own = await plans.findAll({ page: 1, limit: 20 }, student);
      expect(own.data.map((plan) => plan.beneficiaryId)).toEqual([STUDENT]);

      const other = await plans.findAll(
        { page: 1, limit: 20, beneficiaryId: 'student-2' },
        student,
      );
      expect(other.meta.total).toBe(0);

      const otherIes = await plans.findAll(
        { page: 1, limit: 20, iesId: OTHER_IES },
        operator,
      );
      expect(otherIes.meta.total).toBe(0);

      const all = await plans.findAll({ page: 1, limit: 20 }, adminUser);
      expect(all.meta.total).toBe(2);
    });

    it('answers 404 for an unknown plan', async () => {
      await expect(plans.findOne('missing', adminUser)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
