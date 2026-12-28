import { Injectable } from '@nestjs/common';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import {
  CUTOFF_GRADE_AUDIT_ENTITY,
  type CutoffGrade,
  type TrackingMutationResult,
  type TrackingRecord,
} from '../academic-tracking.types.js';
import {
  TrackingRecordDao,
  type TrackingRecordBundle,
} from '../dao/tracking-record.dao.js';
import { mergeCutoff } from '../rules/cutoff-grade-values.js';
import { GradeCalculator } from '../rules/grade-calculator.js';
import {
  buildTrackingDetail,
  sortCutoffsByVersion,
} from '../rules/tracking-detail.js';
import {
  assertObservationsForRiskOrFailure,
  detectSharpGradeDrop,
  type GradingComponent,
} from '../rules/tracking-validation.rules.js';
import { TrackingRiskService } from './tracking-risk.service.js';

/** The rules and dates a cutoff is graded with. */
export interface CutoffContext {
  model: GradingModel;
  version: GradingModelVersion;
  period: AcademicPeriod;
}

/** A cutoff of a locked record that is about to change. */
export interface CutoffChange {
  bundle: TrackingRecordBundle;
  previous: CutoffGrade | null;
  component: GradingComponent;
  ctx: CutoffContext;
  observations: string | undefined;
  forSubmission: boolean;
  auditReason: string | null;
  userId: string;
}

/** Carries a cutoff change over to its record: figures, audit and risk. */
@Injectable()
export class CutoffChangeService {
  constructor(
    private readonly trackingDao: TrackingRecordDao,
    private readonly gradeCalculator: GradeCalculator,
    private readonly audit: AuditLogger,
    private readonly risk: TrackingRiskService,
  ) {}

  /** A risky or failed result needs observations; checked before writing. */
  assertObservations(change: CutoffChange, candidate: CutoffGrade): void {
    if (!change.forSubmission) return;
    const { academicStatus } = this.recalculate(change, candidate).figures;
    assertObservationsForRiskOrFailure({
      academicStatus,
      observations: change.observations ?? change.bundle.record.observations,
    });
  }

  async apply(
    change: CutoffChange,
    saved: CutoffGrade,
    tx: Transaction,
  ): Promise<TrackingMutationResult> {
    const { bundle, ctx } = change;
    this.assertObservations(change, saved);
    const { cutoffGrades, figures } = this.recalculate(change, saved);
    const record = await this.trackingDao.updateComputedFields(
      bundle.record.iesId,
      bundle.record.id,
      {
        ...figures,
        ...(change.observations !== undefined && {
          observations: change.observations,
        }),
      },
      tx,
    );
    await this.recordAudit(change, saved, tx);
    await this.risk.evaluate(record, bundle.englishRecord?.passed ?? null, tx);
    return toResult(change, { record, cutoffGrades, saved, ctx });
  }

  private recalculate({ bundle, ctx }: CutoffChange, cutoff: CutoffGrade) {
    const cutoffGrades = sortCutoffsByVersion(
      mergeCutoff(bundle.cutoffGrades, cutoff),
      ctx.version,
    );
    const figures = this.gradeCalculator.calculate({
      model: ctx.model,
      version: ctx.version,
      cutoffGrades,
      attendancePct: bundle.record.attendancePct,
      failedSubjects: bundle.record.failedSubjects,
    });
    return { cutoffGrades, figures };
  }

  private async recordAudit(
    { bundle, previous, auditReason, userId }: CutoffChange,
    saved: CutoffGrade,
    tx: Transaction,
  ): Promise<void> {
    await this.audit.record(
      {
        userId,
        action: previous ? AuditAction.UPDATE : AuditAction.CREATE,
        entity: CUTOFF_GRADE_AUDIT_ENTITY,
        entityId: saved.id,
        iesId: bundle.record.iesId,
        studentId: bundle.record.beneficiaryId,
        oldValue: previous,
        newValue: saved,
        reason: auditReason,
      },
      tx,
    );
  }
}

function toResult(
  { bundle, component, forSubmission }: CutoffChange,
  after: {
    record: TrackingRecord;
    cutoffGrades: CutoffGrade[];
    saved: CutoffGrade;
    ctx: CutoffContext;
  },
): TrackingMutationResult {
  const { record, cutoffGrades, saved, ctx } = after;
  return {
    detail: buildTrackingDetail({ ...bundle, record, cutoffGrades }, ctx),
    cutoffGrade: saved,
    warnings: forSubmission
      ? detectSharpGradeDrop({
          model: ctx.model,
          version: ctx.version,
          component,
          currentGrade: saved.grade ?? saved.cumulativeGrade,
          notGraded: saved.notGraded,
          existingCutoffs: bundle.cutoffGrades,
        })
      : [],
  };
}
