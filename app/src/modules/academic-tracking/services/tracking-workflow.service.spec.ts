import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AcademicStatus,
  BeneficiaryStatus,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  GradingModelVersionStatus,
  MissingCutoffPolicy,
  PeriodStatus,
  Periodicity,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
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
import { adminUser, operatorOf } from '../../../../test/support/users.js';
import { PureGradeCalculator } from '../rules/grade-calculator.js';
import { TrackingContextService } from './tracking-context.service.js';
import { TrackingCutoffGradesService } from './tracking-cutoff-grades.service.js';
import { TrackingMetricsService } from './tracking-metrics.service.js';
import { TrackingRecordsService } from './tracking-records.service.js';
import { TrackingWorkflowService } from './tracking-workflow.service.js';

const now = new Date('2026-08-01T12:00:00Z');

describe('TrackingWorkflowService', () => {
  let workflow: TrackingWorkflowService;
  let cutoffs: TrackingCutoffGradesService;
  let metrics: TrackingMetricsService;
  let audit: RecordingAuditLogger;
  let recordId: string;
  let versionRef: GradingModelVersion;

  const operator = operatorOf('ies-1');

  beforeEach(async () => {
    const trackingDao = new InMemoryTrackingRecordDao();
    const effectiveModels = new InMemoryEffectiveGradingModelDao();
    const transactions = new FakeTenantTransactionRunner();
    audit = new RecordingAuditLogger();
    const events = new RecordingEventPublisher();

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
      name: '2 Weighted Cutoffs',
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
        { id: 'c1', position: 1, name: 'Cut 1', weightPct: 50, required: true },
        { id: 'c2', position: 2, name: 'Cut 2', weightPct: 50, required: true },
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
      { findVersion: async () => ({ model, version: versionRef }) } as never,
      { findOne: async () => period } as never,
      { canWriteGrades: async () => true } as never,
      { evaluateAcademicRisk: vi.fn() },
      { assertStudentAccess: vi.fn() } as never,
      transactions,
      events,
    );
    const records = new TrackingRecordsService(trackingDao, context, audit);
    const calculator = new PureGradeCalculator();
    cutoffs = new TrackingCutoffGradesService(
      trackingDao,
      calculator,
      context,
      audit,
    );
    metrics = new TrackingMetricsService(
      trackingDao,
      calculator,
      context,
      audit,
    );
    workflow = new TrackingWorkflowService(trackingDao, context, audit);

    versionRef = version;
    const created = await records.create(
      { beneficiaryId: 'ben-1', periodId: 'period-1' },
      operator,
    );
    recordId = created.record.id;
  });

  it('rejects closure requests while required cutoffs are pending (409)', async () => {
    await expect(workflow.requestClosure(recordId, operator)).rejects.toThrow(
      ConflictException,
    );
  });

  it('transitions OPEN -> CLOSURE_REQUESTED -> CLOSED -> CORRECTION_PENDING and locks/unlocks edits', async () => {
    await cutoffs.upsertCutoffGrade(
      recordId,
      { componentId: 'c1', grade: 3.5, notGraded: false, submit: true },
      operator,
    );
    await cutoffs.upsertCutoffGrade(
      recordId,
      { componentId: 'c2', grade: 4.0, notGraded: false, submit: true },
      operator,
    );

    const requested = await workflow.requestClosure(recordId, operator);
    expect(requested.record.status).toBe(
      TrackingRecordStatus.CLOSURE_REQUESTED,
    );
    await expect(
      metrics.updateMetrics(recordId, { attendancePct: 90 }, operator),
    ).rejects.toThrow(ConflictException);

    const closed = await workflow.close(recordId, adminUser);
    expect(closed.record.status).toBe(TrackingRecordStatus.CLOSED);
    expect(closed.record.closedAt).toBeInstanceOf(Date);
    await expect(
      metrics.updateMetrics(recordId, { attendancePct: 95 }, operator),
    ).rejects.toThrow(ConflictException);

    const returned = await workflow.returnForCorrection(
      recordId,
      { reason: 'Verify attendance support' },
      adminUser,
    );
    expect(returned.record.status).toBe(
      TrackingRecordStatus.CORRECTION_PENDING,
    );
    expect(returned.record.returnComment).toBe('Verify attendance support');

    const reEdited = await metrics.updateMetrics(
      recordId,
      { attendancePct: 90 },
      operator,
    );
    expect(reEdited.detail.record.academicStatus).toBe(AcademicStatus.PASSED);
    expect(
      audit.entries.some(
        (entry) =>
          entry.action === AuditAction.STATUS_CHANGE &&
          entry.reason === 'Verify attendance support',
      ),
    ).toBe(true);
  });

  it('rejects closure when extracurricular English is missing and accepts it once recorded', async () => {
    versionRef = {
      ...versionRef,
      englishMode: EnglishMode.EXTRACURRICULAR,
      englishPassingGrade: 3.5,
    };
    await cutoffs.upsertCutoffGrade(
      recordId,
      { componentId: 'c1', grade: 3.5, notGraded: false, submit: true },
      operator,
    );
    await cutoffs.upsertCutoffGrade(
      recordId,
      { componentId: 'c2', grade: 4.0, notGraded: false, submit: true },
      operator,
    );

    await expect(workflow.requestClosure(recordId, operator)).rejects.toThrow(
      ConflictException,
    );

    await metrics.updateMetrics(
      recordId,
      { englishRecord: { applies: true, grade: 4.0, languageLevel: 'B1' } },
      operator,
    );
    const requested = await workflow.requestClosure(recordId, operator);
    expect(requested.record.status).toBe(
      TrackingRecordStatus.CLOSURE_REQUESTED,
    );
  });
});
