import { ConflictException, NotFoundException } from '@nestjs/common';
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
import { operatorOf } from '../../../../test/support/users.js';
import { PureGradeCalculator } from '../rules/grade-calculator.js';
import { TrackingContextService } from './tracking-context.service.js';
import { TrackingCutoffGradesService } from './tracking-cutoff-grades.service.js';
import { TrackingRecordsService } from './tracking-records.service.js';

const now = new Date('2026-08-01T12:00:00Z');

describe('TrackingRecordsService', () => {
  let trackingDao: InMemoryTrackingRecordDao;
  let audit: RecordingAuditLogger;
  let canWriteGrades: ReturnType<typeof vi.fn>;
  let service: TrackingRecordsService;
  let cutoffs: TrackingCutoffGradesService;

  const operator = operatorOf('ies-1');
  const otherOperator = operatorOf('ies-2');

  beforeEach(() => {
    trackingDao = new InMemoryTrackingRecordDao();
    const effectiveModels = new InMemoryEffectiveGradingModelDao();
    const transactions = new FakeTenantTransactionRunner();
    audit = new RecordingAuditLogger();
    const events = new RecordingEventPublisher();
    canWriteGrades = vi.fn().mockResolvedValue(true);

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
      tracksAttendance: false,
      minAttendancePct: null,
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
      id: 'ben-active',
      iesId: 'ies-1',
      programId: 'prog-1',
      currentSemester: 2,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Maria Gomez',
      documentNumber: '123456',
      programName: 'Systems',
    });
    trackingDao.seedBeneficiary({
      id: 'ben-deferred',
      iesId: 'ies-1',
      programId: 'prog-1',
      currentSemester: 2,
      status: BeneficiaryStatus.SUSPENDED,
      fullName: 'Pedro Lopez',
      documentNumber: '654321',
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

    const scope = {
      assertStudentAccess: vi.fn(
        async (
          user: { scope: { type: string; iesId?: string } },
          student: { iesId: string },
        ) => {
          if (user.scope.type === 'IES' && user.scope.iesId !== student.iesId) {
            throw new NotFoundException();
          }
        },
      ),
    };
    const context = new TrackingContextService(
      trackingDao,
      effectiveModels,
      { findVersion: async () => ({ model, version }) } as never,
      { findOne: async () => period } as never,
      { canWriteGrades } as never,
      { evaluateAcademicRisk: vi.fn() },
      scope as never,
      transactions,
      events,
    );
    service = new TrackingRecordsService(trackingDao, context, audit);
    cutoffs = new TrackingCutoffGradesService(
      trackingDao,
      new PureGradeCalculator(),
      context,
      audit,
    );
  });

  it('creates a tracking record for an ACTIVE beneficiary and audits CREATE', async () => {
    const created = await service.create(
      { beneficiaryId: 'ben-active', periodId: 'period-1' },
      operator,
    );
    expect(created.record.versionId).toBe('ver-1');
    expect(created.record.status).toBe(TrackingRecordStatus.OPEN);
    expect(audit.entries).toHaveLength(1);
    expect(audit.entries[0]?.action).toBe(AuditAction.CREATE);
  });

  it('rejects opening a tracking record for a non-ACTIVE beneficiary (409)', async () => {
    await expect(
      service.create(
        { beneficiaryId: 'ben-deferred', periodId: 'period-1' },
        operator,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects opening a tracking record when the period is closed for the IES (409)', async () => {
    canWriteGrades.mockResolvedValueOnce(false);
    await expect(
      service.create(
        { beneficiaryId: 'ben-active', periodId: 'period-1' },
        operator,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('reads by period without creating (404 when absent) and hides out-of-scope records (404)', async () => {
    await expect(
      service.findForPeriod('ben-active', 'period-1', operator),
    ).rejects.toThrow(NotFoundException);
    expect(audit.entries).toHaveLength(0);

    const created = await service.create(
      { beneficiaryId: 'ben-active', periodId: 'period-1' },
      operator,
    );
    const loaded = await service.findForPeriod(
      'ben-active',
      'period-1',
      operator,
    );
    expect(loaded.record.id).toBe(created.record.id);

    await expect(
      service.findOne(created.record.id, otherOperator),
    ).rejects.toThrow(NotFoundException);
  });

  it('moves an OPEN record created before the promotion to the new semester', async () => {
    const { record } = await service.create(
      { beneficiaryId: 'ben-active', periodId: 'period-1' },
      operator,
    );

    const result = await service.createForPromotion({
      iesId: 'ies-1',
      beneficiaryId: 'ben-active',
      periodId: 'period-1',
      programId: 'prog-1',
      semester: 3,
      userId: operator.id,
    });

    expect(result?.created).toBe(false);
    expect(result?.detail.record).toMatchObject({ id: record.id, semester: 3 });
    expect(audit.entries.at(-1)).toMatchObject({
      action: AuditAction.UPDATE,
      oldValue: { semester: 2 },
      newValue: { semester: 3 },
    });
  });

  it('returns chronological cutoff history and rejects unknown cutoffs (404)', async () => {
    const { record } = await service.create(
      { beneficiaryId: 'ben-active', periodId: 'period-1' },
      operator,
    );
    const submitted = await cutoffs.upsertCutoffGrade(
      record.id,
      {
        componentId: 'c1',
        grade: 4.0,
        gradedOn: '2026-09-01',
        notGraded: false,
        submit: true,
      },
      operator,
    );
    const cutoffId = submitted.cutoffGrade?.id ?? '';
    expect(cutoffId).not.toBe('');

    await cutoffs.correctCutoffGrade(
      record.id,
      cutoffId,
      { grade: 4.4, correctionReason: 'Lab grade updated' },
      operator,
    );

    const history = await service.getCutoffHistory(
      record.id,
      cutoffId,
      operator,
    );
    expect(history).toHaveLength(2);
    expect(history[0]?.action).toBe(AuditAction.CREATE);
    expect(history[1]).toMatchObject({
      action: AuditAction.UPDATE,
      reason: 'Lab grade updated',
      previousValue: expect.objectContaining({ grade: 4.0 }),
      newValue: expect.objectContaining({ grade: 4.4 }),
    });

    await expect(
      service.getCutoffHistory(record.id, 'missing-cutoff', operator),
    ).rejects.toThrow(NotFoundException);
  });
});
