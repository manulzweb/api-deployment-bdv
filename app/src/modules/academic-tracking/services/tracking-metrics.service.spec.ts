import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BeneficiaryStatus,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  GradingModelVersionStatus,
  MissingCutoffPolicy,
  PeriodStatus,
  Periodicity,
  TrackingWarningCode,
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
import { operatorOf } from '../../../../test/support/users.js';
import { PureGradeCalculator } from '../rules/grade-calculator.js';
import { TrackingContextService } from './tracking-context.service.js';
import { TrackingMetricsService } from './tracking-metrics.service.js';
import { TrackingRecordsService } from './tracking-records.service.js';

const now = new Date('2026-08-01T12:00:00Z');

describe('TrackingMetricsService', () => {
  let service: TrackingMetricsService;
  let currentVersion: GradingModelVersion;
  let recordId: string;

  const operator = operatorOf('ies-1');

  beforeEach(async () => {
    const trackingDao = new InMemoryTrackingRecordDao();
    const effectiveModels = new InMemoryEffectiveGradingModelDao();
    const transactions = new FakeTenantTransactionRunner();
    const audit = new RecordingAuditLogger();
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
        {
          id: 'c1',
          position: 1,
          name: 'Cut 1',
          weightPct: 100,
          required: true,
        },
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
      {
        findVersion: async () => ({ model, version: currentVersion }),
      } as never,
      { findOne: async () => period } as never,
      { canWriteGrades: async () => true } as never,
      { evaluateAcademicRisk: vi.fn() },
      { assertStudentAccess: vi.fn() } as never,
      transactions,
      events,
    );
    const records = new TrackingRecordsService(trackingDao, context, audit);
    service = new TrackingMetricsService(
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

  it('computes passed on EXTRACURRICULAR English and emits LOW_ATTENDANCE warning', async () => {
    const result = await service.updateMetrics(
      recordId,
      {
        attendancePct: 75,
        failedSubjects: 0,
        merits: 'Honor roll',
        observations: 'Low attendance alert',
        englishRecord: { applies: true, grade: 4.0, languageLevel: 'B1' },
      },
      operator,
    );
    expect(result.detail.englishRecord?.passed).toBe(true);
    expect(result.warnings[0]?.code).toBe(TrackingWarningCode.LOW_ATTENDANCE);
  });

  it('clears academic risk when the metrics causing it are explicitly cleared', async () => {
    await service.updateMetrics(recordId, { attendancePct: 50 }, operator);
    const cleared = await service.updateMetrics(
      recordId,
      { attendancePct: null },
      operator,
    );
    expect(cleared.detail.record.academicStatus).toBeNull();
    expect(cleared.detail.record.attendancePct).toBeNull();
  });

  it('rejects englishRecord when englishMode is not EXTRACURRICULAR (400)', async () => {
    currentVersion = { ...currentVersion, englishMode: EnglishMode.CURRICULAR };
    await expect(
      service.updateMetrics(
        recordId,
        { englishRecord: { applies: true, grade: 4.0 } },
        operator,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects attendance, failedSubjects or merits when not tracked by the model (400)', async () => {
    currentVersion = {
      ...currentVersion,
      tracksAttendance: false,
      minAttendancePct: null,
      tracksFailedSubjects: false,
      maxFailedSubjects: null,
      tracksMerits: false,
    };
    await expect(
      service.updateMetrics(recordId, { attendancePct: 90 }, operator),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.updateMetrics(recordId, { failedSubjects: 1 }, operator),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.updateMetrics(recordId, { merits: 'Dean list' }, operator),
    ).rejects.toThrow(BadRequestException);
  });
});
