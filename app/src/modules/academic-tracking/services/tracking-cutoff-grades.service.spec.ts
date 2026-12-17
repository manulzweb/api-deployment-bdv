import { BadRequestException, ConflictException } from '@nestjs/common';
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
  TrackingWarningCode,
} from '../../../common/enums/index.js';
import type { RiskEvaluator } from '../../../common/ports/risk-evaluator.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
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
import { operatorOf } from '../../../../test/support/users.js';
import { PureGradeCalculator } from '../rules/grade-calculator.js';
import { TrackingContextService } from './tracking-context.service.js';
import { TrackingCutoffGradesService } from './tracking-cutoff-grades.service.js';
import { TrackingRecordsService } from './tracking-records.service.js';

const now = new Date('2026-08-01T12:00:00Z');

describe('TrackingCutoffGradesService', () => {
  let service: TrackingCutoffGradesService;
  let records: TrackingRecordsService;
  let audit: RecordingAuditLogger;
  let evaluateAcademicRisk: ReturnType<
    typeof vi.fn<RiskEvaluator['evaluateAcademicRisk']>
  >;
  let recordId: string;

  const operator = operatorOf('ies-1');

  beforeEach(async () => {
    const trackingDao = new InMemoryTrackingRecordDao();
    const effectiveModels = new InMemoryEffectiveGradingModelDao();
    const transactions = new FakeTenantTransactionRunner();
    audit = new RecordingAuditLogger();
    const events = new RecordingEventPublisher();
    evaluateAcademicRisk = vi
      .fn<RiskEvaluator['evaluateAcademicRisk']>()
      .mockResolvedValue(undefined);

    const period: AcademicPeriod = {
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
    const model: GradingModel = {
      id: 'model-1',
      code: 'M1',
      name: '3 Weighted Cutoffs',
      modelType: GradingModelType.CUTOFFS,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    const version: GradingModelVersion = {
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
      englishMode: EnglishMode.NOT_APPLICABLE,
      englishPassingGrade: null,
      tracksMerits: false,
      tracksFailedSubjects: false,
      maxFailedSubjects: null,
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
    effectiveModels.registerPeriod('period-1', period.startDate);
    effectiveModels.assign({
      iesId: 'ies-1',
      programId: null,
      versionId: 'ver-1',
      fromPeriodId: 'period-1',
      toPeriodId: null,
    });

    const context = new TrackingContextService(
      trackingDao,
      effectiveModels,
      { findVersion: async () => ({ model, version }) } as never,
      { findOne: async () => period } as never,
      { canWriteGrades: async () => true } as never,
      { evaluateAcademicRisk },
      { assertStudentAccess: vi.fn() } as never,
      transactions,
      events,
    );
    records = new TrackingRecordsService(trackingDao, context, audit);
    service = new TrackingCutoffGradesService(
      trackingDao,
      new PureGradeCalculator(),
      context,
      audit,
    );

    const created = await records.create(
      { beneficiaryId: 'ben-1', periodId: 'period-1' },
      operator,
    );
    recordId = created.record.id;
  });

  it('rejects grades outside model scale (400)', async () => {
    await expect(
      service.upsertCutoffGrade(
        recordId,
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
  });

  it('rejects gradedOn outside the academic period (400)', async () => {
    await expect(
      service.upsertCutoffGrade(
        recordId,
        {
          componentId: 'c1',
          grade: 4.0,
          gradedOn: '2026-07-01',
          notGraded: false,
          submit: true,
        },
        operator,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects skipping earlier cutoffs (409)', async () => {
    await expect(
      service.upsertCutoffGrade(
        recordId,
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
  });

  it('keeps DRAFT cutoffs out of estimatedGrade, academicStatus and sharp-drop warnings', async () => {
    const draft = await service.upsertCutoffGrade(
      recordId,
      {
        componentId: 'c1',
        grade: 1.5,
        gradedOn: '2026-09-01',
        notGraded: false,
        submit: false,
      },
      operator,
    );
    expect(draft.cutoffGrade?.status).toBe(CutoffGradeStatus.DRAFT);
    expect(draft.detail.record.estimatedGrade).toBeNull();
    expect(draft.detail.record.academicStatus).toBeNull();
    expect(draft.warnings).toEqual([]);
  });

  it('blocks overwriting a SUBMITTED cutoff via upsert (409)', async () => {
    await service.upsertCutoffGrade(
      recordId,
      {
        componentId: 'c1',
        grade: 4.5,
        gradedOn: '2026-09-01',
        notGraded: false,
        submit: true,
      },
      operator,
    );
    await expect(
      service.upsertCutoffGrade(
        recordId,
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

  it('corrects a SUBMITTED cutoff with mandatory reason, audits old/new and recalculates', async () => {
    const first = await service.upsertCutoffGrade(
      recordId,
      {
        componentId: 'c1',
        grade: 4.5,
        gradedOn: '2026-09-01',
        notGraded: false,
        submit: true,
      },
      operator,
    );
    const cutoffId = first.cutoffGrade?.id ?? '';

    const corrected = await service.correctCutoffGrade(
      recordId,
      cutoffId,
      { grade: 4.6, correctionReason: 'Grade review approved' },
      operator,
    );
    expect(corrected.cutoffGrade?.grade).toBe(4.6);
    expect(corrected.cutoffGrade?.correctionReason).toBe(
      'Grade review approved',
    );
    expect(audit.entries.at(-1)).toMatchObject({
      action: AuditAction.UPDATE,
      reason: 'Grade review approved',
      oldValue: expect.objectContaining({ grade: 4.5 }),
      newValue: expect.objectContaining({ grade: 4.6 }),
    });
  });

  it('requires observations when submitting an AT_RISK grade and emits SHARP_GRADE_DROP', async () => {
    await service.upsertCutoffGrade(
      recordId,
      {
        componentId: 'c1',
        grade: 4.6,
        gradedOn: '2026-09-01',
        notGraded: false,
        submit: true,
      },
      operator,
    );

    await expect(
      service.upsertCutoffGrade(
        recordId,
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

    const second = await service.upsertCutoffGrade(
      recordId,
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
    expect(second.detail.record.academicStatus).toBe(AcademicStatus.AT_RISK);
    expect(second.warnings[0]?.code).toBe(TrackingWarningCode.SHARP_GRADE_DROP);
    expect(evaluateAcademicRisk).toHaveBeenCalled();
  });
});
