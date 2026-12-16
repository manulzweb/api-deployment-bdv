import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AcademicStatus,
  BeneficiaryStatus,
  CutoffGradeStatus,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  GradingModelVersionStatus,
  MissingCutoffPolicy,
  PeriodStatus,
  Periodicity,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import {
  InMemoryEffectiveGradingModelDao,
  InMemoryTrackingRecordDao,
} from '../../../../test/support/in-memory-tracking.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
  RecordingEventPublisher,
} from '../../../../test/support/recording-ports.js';
import { adminUser, operatorOf } from '../../../../test/support/users.js';
import { PureGradeCalculator } from '../ports/grade-calculator.js';
import { RiskEvaluator } from '../ports/risk-evaluator.js';
import { TrackingRecordsService } from './tracking-records.service.js';

const now = new Date('2026-08-01T12:00:00Z');

function makeScopeMock() {
  return {
    assertStudentAccess: vi.fn(
      async (
        user: { scope: { type: string; iesId?: string; studentId?: string } },
        student: { id: string; iesId: string },
      ) => {
        if (user.scope.type === 'GLOBAL') return;
        if (user.scope.type === 'IES' && user.scope.iesId === student.iesId) {
          return;
        }
        if (
          user.scope.type === 'STUDENT' &&
          user.scope.studentId === student.id
        ) {
          return;
        }
        throw new NotFoundException();
      },
    ),
  };
}

describe('TrackingRecordsService', () => {
  let trackingDao: InMemoryTrackingRecordDao;
  let effectiveModels: InMemoryEffectiveGradingModelDao;
  let transactions: FakeTenantTransactionRunner;
  let audit: RecordingAuditLogger;
  let events: RecordingEventPublisher;
  let evaluateAcademicRisk: ReturnType<
    typeof vi.fn<RiskEvaluator['evaluateAcademicRisk']>
  >;
  let canWriteGrades: ReturnType<typeof vi.fn>;
  let currentPeriod: AcademicPeriod;
  let currentModel: GradingModel;
  let currentVersion: GradingModelVersion;
  let service: TrackingRecordsService;

  const operator = operatorOf('ies-1');
  const otherOperator = operatorOf('ies-2');

  beforeEach(() => {
    trackingDao = new InMemoryTrackingRecordDao();
    effectiveModels = new InMemoryEffectiveGradingModelDao();
    transactions = new FakeTenantTransactionRunner();
    audit = new RecordingAuditLogger();
    events = new RecordingEventPublisher();
    evaluateAcademicRisk = vi
      .fn<RiskEvaluator['evaluateAcademicRisk']>()
      .mockResolvedValue(undefined);
    canWriteGrades = vi.fn().mockResolvedValue(true);

    currentPeriod = {
      id: 'period-1',
      code: '2026-2',
      startDate: new Date('2026-08-01T00:00:00.000-05:00'),
      endDate: new Date('2026-12-15T23:59:59.999-05:00'),
      gradeDeadline: new Date('2026-12-10T23:59:59.999-05:00'),
      gradeCutoffWindows: [],
      selfReportWindows: [],
      status: PeriodStatus.OPEN,
      createdAt: now,
      updatedAt: now,
    };

    currentModel = {
      id: 'model-1',
      code: 'CUTOFFS_3_WEIGHTED',
      name: '3 Weighted Cutoffs',
      modelType: GradingModelType.CUTOFFS,
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    currentVersion = {
      id: 'ver-1',
      gradingModelId: 'model-1',
      version: 1,
      sourceVersionId: null,
      status: GradingModelVersionStatus.PUBLISHED,
      publishedById: 'admin',
      publishedAt: now,
      scaleMin: 0,
      scaleMax: 5,
      decimals: 2,
      passingGrade: 3,
      riskThreshold: 3.3,
      periodicity: Periodicity.SEMIANNUAL,
      tracksAttendance: true,
      minAttendancePct: 80,
      englishMode: EnglishMode.EXTRACURRICULAR,
      englishPassingGrade: 3.5,
      tracksMerits: true,
      tracksFailedSubjects: true,
      maxFailedSubjects: 1,
      cutoffConfig: {
        gradeType: CutoffGradeType.WEIGHTED,
        projectProgress: null,
        missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
      },
      singleGradeConfig: null,
      components: [
        { id: 'c1', position: 1, name: 'Cut 1', weightPct: 30, required: true },
        { id: 'c2', position: 2, name: 'Cut 2', weightPct: 30, required: true },
        { id: 'c3', position: 3, name: 'Cut 3', weightPct: 40, required: true },
      ],
      promotionRules: [],
      riskRules: [],
      createdAt: now,
      updatedAt: now,
    };

    trackingDao.seedBeneficiary({
      id: 'ben-1',
      iesId: 'ies-1',
      programId: 'prog-1',
      currentSemester: 2,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Maria Gomez',
      documentNumber: '123456',
      programName: 'Systems',
    });
    effectiveModels.registerPeriod('period-1', currentPeriod.startDate);
    effectiveModels.assign({
      iesId: 'ies-1',
      programId: null,
      versionId: 'ver-1',
      fromPeriodId: 'period-1',
      toPeriodId: null,
    });

    const riskEvaluator: RiskEvaluator = { evaluateAcademicRisk };
    service = new TrackingRecordsService(
      trackingDao,
      effectiveModels,
      {
        findVersion: async () => ({
          model: currentModel,
          version: currentVersion,
        }),
      } as never,
      { findOne: async () => currentPeriod } as never,
      { canWriteGrades } as never,
      new PureGradeCalculator(),
      riskEvaluator,
      makeScopeMock() as never,
      transactions,
      audit,
      events,
    );
  });

  it('reads a record by period without creating it and validates canWriteGrades', async () => {
    // A read never creates the record: 404 and nothing in the audit log.
    await expect(
      service.findForPeriod('ben-1', 'period-1', operator),
    ).rejects.toThrow(NotFoundException);
    expect(audit.entries).toHaveLength(0);

    await service.create(
      { beneficiaryId: 'ben-1', periodId: 'period-1' },
      operator,
    );
    const created = await service.findForPeriod('ben-1', 'period-1', operator);
    expect(created.record.versionId).toBe('ver-1');
    expect(created.record.status).toBe(TrackingRecordStatus.OPEN);
    expect(audit.entries).toHaveLength(1);

    // Other IES operator receives 404.
    await expect(
      service.findOne(created.record.id, otherOperator),
    ).rejects.toThrow(NotFoundException);

    // Closed period rejects grade writes.
    canWriteGrades.mockResolvedValueOnce(false);
    await expect(
      service.upsertCutoffGrade(
        created.record.id,
        {
          componentId: 'c1',
          grade: 4.0,
          gradedOn: '2026-09-01',
          notGraded: false,
          submit: true,
        },
        operator,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('validates scale, period date, cutoff order, locked SUBMITTED edits and correction with sharp drop warning', async () => {
    const { record } = await service.create(
      { beneficiaryId: 'ben-1', periodId: 'period-1' },
      operator,
    );

    // Out of scale -> 400.
    await expect(
      service.upsertCutoffGrade(
        record.id,
        {
          componentId: 'c1',
          grade: 5.5,
          gradedOn: '2026-09-01',
          notGraded: false,
          submit: true,
        },
        operator,
      ),
    ).rejects.toThrow(BadRequestException);

    // Out of period date range -> 400.
    await expect(
      service.upsertCutoffGrade(
        record.id,
        {
          componentId: 'c1',
          grade: 4.2,
          gradedOn: '2026-07-01',
          notGraded: false,
          submit: true,
        },
        operator,
      ),
    ).rejects.toThrow(BadRequestException);

    // Skipping cutoff 1 -> 409.
    await expect(
      service.upsertCutoffGrade(
        record.id,
        {
          componentId: 'c2',
          grade: 4.0,
          gradedOn: '2026-10-01',
          notGraded: false,
          submit: true,
        },
        operator,
      ),
    ).rejects.toThrow(ConflictException);

    // Submit cutoff 1 (4.5).
    const first = await service.upsertCutoffGrade(
      record.id,
      {
        componentId: 'c1',
        grade: 4.5,
        gradedOn: '2026-09-01',
        notGraded: false,
        submit: true,
      },
      operator,
    );
    expect(first.cutoffGrade?.status).toBe(CutoffGradeStatus.SUBMITTED);
    expect(first.detail.record.estimatedGrade).toBe(4.5);

    // Overwriting SUBMITTED via upsert is blocked (409).
    await expect(
      service.upsertCutoffGrade(
        record.id,
        {
          componentId: 'c1',
          grade: 4.0,
          gradedOn: '2026-09-01',
          notGraded: false,
          submit: true,
        },
        operator,
      ),
    ).rejects.toThrow(ConflictException);

    // Correcting SUBMITTED cutoff 1 records audit old/new/reason and recalculates.
    const corrected = await service.correctCutoffGrade(
      record.id,
      first.cutoffGrade!.id,
      { grade: 4.6, correctionReason: 'Grade review approved' },
      operator,
    );
    expect(corrected.cutoffGrade?.grade).toBe(4.6);
    expect(corrected.cutoffGrade?.correctionReason).toBe(
      'Grade review approved',
    );
    expect(audit.entries.at(-1)).toMatchObject({
      action: 'UPDATE',
      reason: 'Grade review approved',
      oldValue: expect.objectContaining({ grade: 4.5 }),
      newValue: expect.objectContaining({ grade: 4.6 }),
    });

    // Submit cutoff 2 with sharp drop (4.6 -> 1.8, avg 3.2 < 3.3): requires observations when AT_RISK.
    await expect(
      service.upsertCutoffGrade(
        record.id,
        {
          componentId: 'c2',
          grade: 1.8,
          gradedOn: '2026-10-15',
          notGraded: false,
          submit: true,
        },
        operator,
      ),
    ).rejects.toThrow(BadRequestException);

    // Save as DRAFT first (allowed without observations), then submit with observations -> returns warning!
    const draftSecond = await service.upsertCutoffGrade(
      record.id,
      {
        componentId: 'c2',
        grade: 1.8,
        gradedOn: '2026-10-15',
        notGraded: false,
        submit: false,
      },
      operator,
    );
    expect(draftSecond.detail.record.academicStatus).toBe(
      AcademicStatus.AT_RISK,
    );

    const second = await service.upsertCutoffGrade(
      record.id,
      {
        componentId: 'c2',
        grade: 1.8,
        gradedOn: '2026-10-15',
        notGraded: false,
        observations: 'Academic tutoring assigned',
        submit: true,
      },
      operator,
    );
    expect(second.warnings).toHaveLength(1);
    expect(second.warnings[0]?.code).toBe('SHARP_GRADE_DROP');
    expect(evaluateAcademicRisk).toHaveBeenCalled();
  });

  it('enforces conditional English rules and completes the full status machine with AuditLogger', async () => {
    const { record } = await service.create(
      { beneficiaryId: 'ben-1', periodId: 'period-1' },
      operator,
    );

    // Extracurricular English works.
    const metricsRes = await service.updateMetrics(
      record.id,
      {
        attendancePct: 75,
        failedSubjects: 0,
        merits: 'Honor roll',
        observations: 'Low attendance alert',
        englishRecord: { applies: true, grade: 4.0, languageLevel: 'B1' },
      },
      operator,
    );
    expect(metricsRes.detail.englishRecord?.passed).toBe(true);
    expect(metricsRes.warnings[0]?.code).toBe('LOW_ATTENDANCE');

    // If English is CURRICULAR, editing englishRecord is rejected.
    currentVersion = { ...currentVersion, englishMode: EnglishMode.CURRICULAR };
    await expect(
      service.updateMetrics(
        record.id,
        { englishRecord: { applies: true, grade: 4.0 } },
        operator,
      ),
    ).rejects.toThrow(BadRequestException);

    // Cannot request closure while cutoffs are pending.
    await expect(service.requestClosure(record.id, operator)).rejects.toThrow(
      ConflictException,
    );

    // Submit all 3 cutoffs.
    await service.upsertCutoffGrade(
      record.id,
      { componentId: 'c1', grade: 3.5, notGraded: false, submit: true },
      operator,
    );
    await service.upsertCutoffGrade(
      record.id,
      { componentId: 'c2', grade: 3.5, notGraded: false, submit: true },
      operator,
    );
    const third = await service.upsertCutoffGrade(
      record.id,
      { componentId: 'c3', grade: 4.0, notGraded: false, submit: true },
      operator,
    );
    // Section 4.4: with a final grade, low attendance is a warning, not AT_RISK.
    expect(third.detail.record.finalGrade).toBe(3.7);
    expect(third.detail.record.academicStatus).toBe(AcademicStatus.PASSED);

    // Request closure -> CLOSURE_REQUESTED (locks edits).
    const requested = await service.requestClosure(record.id, operator);
    expect(requested.record.status).toBe(
      TrackingRecordStatus.CLOSURE_REQUESTED,
    );
    await expect(
      service.updateMetrics(record.id, { attendancePct: 90 }, operator),
    ).rejects.toThrow(ConflictException);

    // Approve closure -> CLOSED (locks edits).
    const closed = await service.close(record.id, adminUser);
    expect(closed.record.status).toBe(TrackingRecordStatus.CLOSED);
    expect(closed.record.closedAt).toBeInstanceOf(Date);
    await expect(
      service.updateMetrics(record.id, { attendancePct: 95 }, operator),
    ).rejects.toThrow(ConflictException);

    // Return for correction -> CORRECTION_PENDING (re-enables edits, requires reason).
    const returned = await service.returnForCorrection(
      record.id,
      { reason: 'Verify attendance support' },
      adminUser,
    );
    expect(returned.record.status).toBe(
      TrackingRecordStatus.CORRECTION_PENDING,
    );
    expect(returned.record.returnComment).toBe('Verify attendance support');

    const reEdited = await service.updateMetrics(
      record.id,
      { attendancePct: 90 },
      operator,
    );
    expect(reEdited.detail.record.academicStatus).toBe(AcademicStatus.PASSED);
    expect(
      audit.entries.some(
        (entry) =>
          entry.action === 'STATUS_CHANGE' &&
          entry.reason === 'Verify attendance support',
      ),
    ).toBe(true);
  });
});
