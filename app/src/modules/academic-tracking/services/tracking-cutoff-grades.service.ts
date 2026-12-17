import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { CutoffGradeStatus } from '../../../common/enums/index.js';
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
  type CalendarDate,
  type CutoffGrade,
  type TrackingMutationResult,
} from '../academic-tracking.types.js';
import {
  TrackingRecordDao,
  type TrackingRecordBundle,
  type UpsertCutoffGradeParams,
} from '../dao/tracking-record.dao.js';
import type { CorrectCutoffGradeDto } from '../dto/correct-cutoff-grade.dto.js';
import type { UpsertCutoffGradeDto } from '../dto/upsert-cutoff-grade.dto.js';
import { GradeCalculator } from '../rules/grade-calculator.js';
import {
  assertComponentInVersion,
  assertCutoffCanBeCorrected,
  assertCutoffNotSubmitted,
  assertObservationsForRiskOrFailure,
  detectSharpGradeDrop,
  validateCutoffInput,
  type CutoffInputValues,
  type GradingComponent,
  type ValidatedCutoffValues,
} from '../rules/tracking-validation.rules.js';
import {
  TrackingContextService,
  sortCutoffsByVersion,
} from './tracking-context.service.js';

interface CutoffContext {
  model: GradingModel;
  version: GradingModelVersion;
  period: AcademicPeriod;
}

interface CutoffPayloadParams {
  recordId: string;
  componentId: string;
  validated: ValidatedCutoffValues;
  gradedOn: CalendarDate | null;
  notGradedReason: string | null;
  notes: string | null;
  status: CutoffGradeStatus;
  userId: string;
  submittedAt: Date | null;
}

/** Captures DRAFT/SUBMITTED cutoff grades and handles locked corrections. */
@Injectable()
export class TrackingCutoffGradesService {
  constructor(
    private readonly trackingDao: TrackingRecordDao,
    private readonly gradeCalculator: GradeCalculator,
    private readonly context: TrackingContextService,
    private readonly audit: AuditLogger,
  ) {}

  /** Registers or updates a DRAFT cutoff grade, or submits it as SUBMITTED. */
  async upsertCutoffGrade(
    recordId: string,
    dto: UpsertCutoffGradeDto,
    user: AuthUser,
  ): Promise<TrackingMutationResult> {
    const initial = await this.context.getAccessibleBundle(recordId, user);
    await this.context.assertWritableForIes(
      initial.record.periodId,
      initial.record.iesId,
    );
    const ctx = await this.loadContext(initial.record);

    const result = await this.context.runInIes(initial.record.iesId, (tx) =>
      this.executeUpsert(initial.record.iesId, recordId, dto, user.id, ctx, tx),
    );
    await this.context.publishUpdatedEvent(result.detail.record, user.id);
    return result;
  }

  /** Corrects a SUBMITTED cutoff grade with a mandatory reason and audit entry. */
  async correctCutoffGrade(
    recordId: string,
    cutoffId: string,
    dto: CorrectCutoffGradeDto,
    user: AuthUser,
  ): Promise<TrackingMutationResult> {
    const initial = await this.context.getAccessibleBundle(recordId, user);
    await this.context.assertWritableForIes(
      initial.record.periodId,
      initial.record.iesId,
    );
    const ctx = await this.loadContext(initial.record);

    const result = await this.context.runInIes(initial.record.iesId, (tx) =>
      this.executeCorrection(
        initial.record.iesId,
        recordId,
        cutoffId,
        dto,
        user.id,
        ctx,
        tx,
      ),
    );
    await this.context.publishUpdatedEvent(result.detail.record, user.id);
    return result;
  }

  private async loadContext(record: {
    versionId: string;
    periodId: string;
  }): Promise<CutoffContext> {
    const [{ model, version }, period] = await Promise.all([
      this.context.findVersion(record.versionId),
      this.context.findPeriod(record.periodId),
    ]);
    return { model, version, period };
  }

  private async executeUpsert(
    iesId: string,
    recordId: string,
    dto: UpsertCutoffGradeDto,
    userId: string,
    ctx: CutoffContext,
    tx: Transaction,
  ): Promise<TrackingMutationResult> {
    const bundle = await this.context.lockEditableBundle(iesId, recordId, tx);
    const component = assertComponentInVersion(dto.componentId, ctx.version);
    const previous = bundle.cutoffGrades.find(
      (item) => item.componentId === dto.componentId,
    );
    assertCutoffNotSubmitted(previous);

    const validated = validateCutoffInput({
      model: ctx.model,
      version: ctx.version,
      component,
      input: dto,
      existingCutoffs: bundle.cutoffGrades,
      period: ctx.period,
      forSubmission: dto.submit,
    });
    const fields = buildCutoffFields({
      recordId,
      componentId: dto.componentId,
      validated,
      gradedOn: dto.gradedOn ?? null,
      notGradedReason: dto.notGradedReason ?? null,
      notes: dto.notes ?? null,
      status: dto.submit
        ? CutoffGradeStatus.SUBMITTED
        : CutoffGradeStatus.DRAFT,
      userId,
      submittedAt: dto.submit ? new Date() : null,
    });

    if (dto.submit) {
      this.assertObservationsOnPreview(
        bundle,
        buildPreviewCutoff(previous, fields),
        ctx,
        dto.observations,
      );
    }

    const saved = await this.trackingDao.upsertCutoffGrade(fields, tx);
    return this.finalizeCutoffChange({
      bundle,
      previousCutoff: previous ?? null,
      savedCutoff: saved,
      ctx,
      component,
      observationsInput: dto.observations,
      forSubmission: dto.submit,
      auditReason: null,
      userId,
      tx,
    });
  }

  private async executeCorrection(
    iesId: string,
    recordId: string,
    cutoffId: string,
    dto: CorrectCutoffGradeDto,
    userId: string,
    ctx: CutoffContext,
    tx: Transaction,
  ): Promise<TrackingMutationResult> {
    const bundle = await this.context.lockEditableBundle(iesId, recordId, tx);
    const existing = bundle.cutoffGrades.find((item) => item.id === cutoffId);
    assertCutoffCanBeCorrected(existing, dto.correctionReason);
    const component = assertComponentInVersion(
      existing.componentId,
      ctx.version,
    );

    const merged = mergeCorrectionInput(existing, dto);
    const validated = validateCutoffInput({
      model: ctx.model,
      version: ctx.version,
      component,
      input: merged,
      existingCutoffs: bundle.cutoffGrades,
      period: ctx.period,
      forSubmission: true,
    });
    const fields = buildCutoffFields({
      recordId,
      componentId: existing.componentId,
      validated,
      gradedOn: merged.gradedOn ?? null,
      notGradedReason: merged.notGradedReason ?? null,
      notes: merged.notes ?? null,
      status: CutoffGradeStatus.SUBMITTED,
      userId,
      submittedAt: new Date(),
    });

    this.assertObservationsOnPreview(
      bundle,
      buildPreviewCutoff(existing, fields),
      ctx,
      dto.observations,
    );

    const saved = await this.trackingDao.correctCutoffGrade(
      {
        cutoffGradeId: cutoffId,
        grade: fields.grade,
        cumulativeGrade: fields.cumulativeGrade,
        progressPct: fields.progressPct,
        gradedOn: fields.gradedOn,
        notGraded: fields.notGraded,
        notGradedReason: fields.notGradedReason,
        notes: fields.notes,
        correctionReason: dto.correctionReason,
        registeredById: userId,
        submittedAt: fields.submittedAt ?? new Date(),
      },
      tx,
    );

    return this.finalizeCutoffChange({
      bundle,
      previousCutoff: existing,
      savedCutoff: saved,
      ctx,
      component,
      observationsInput: dto.observations,
      forSubmission: true,
      auditReason: dto.correctionReason,
      userId,
      tx,
    });
  }

  private assertObservationsOnPreview(
    bundle: TrackingRecordBundle,
    candidate: CutoffGrade,
    ctx: CutoffContext,
    observationsInput: string | undefined,
  ): void {
    const mergedCutoffs = sortCutoffsByVersion(
      mergeCutoff(bundle.cutoffGrades, candidate),
      ctx.version,
    );
    const preview = this.gradeCalculator.calculate({
      model: ctx.model,
      version: ctx.version,
      cutoffGrades: mergedCutoffs,
      attendancePct: bundle.record.attendancePct,
      failedSubjects: bundle.record.failedSubjects,
    });
    assertObservationsForRiskOrFailure({
      academicStatus: preview.academicStatus,
      observations: observationsInput ?? bundle.record.observations,
    });
  }

  private async finalizeCutoffChange(params: {
    bundle: TrackingRecordBundle;
    previousCutoff: CutoffGrade | null;
    savedCutoff: CutoffGrade;
    ctx: CutoffContext;
    component: GradingComponent;
    observationsInput: string | undefined;
    forSubmission: boolean;
    auditReason: string | null;
    userId: string;
    tx: Transaction;
  }): Promise<TrackingMutationResult> {
    const { bundle, previousCutoff, savedCutoff, ctx, component } = params;
    const updatedCutoffs = sortCutoffsByVersion(
      mergeCutoff(bundle.cutoffGrades, savedCutoff),
      ctx.version,
    );
    const calc = this.gradeCalculator.calculate({
      model: ctx.model,
      version: ctx.version,
      cutoffGrades: updatedCutoffs,
      attendancePct: bundle.record.attendancePct,
      failedSubjects: bundle.record.failedSubjects,
    });

    if (params.forSubmission) {
      assertObservationsForRiskOrFailure({
        academicStatus: calc.academicStatus,
        observations: params.observationsInput ?? bundle.record.observations,
      });
    }

    const updatedRecord = await this.trackingDao.updateComputedFields(
      bundle.record.iesId,
      bundle.record.id,
      {
        ...calc,
        ...(params.observationsInput !== undefined && {
          observations: params.observationsInput,
        }),
      },
      params.tx,
    );

    await this.audit.record(
      {
        userId: params.userId,
        action: previousCutoff ? AuditAction.UPDATE : AuditAction.CREATE,
        entity: CUTOFF_GRADE_AUDIT_ENTITY,
        entityId: savedCutoff.id,
        iesId: bundle.record.iesId,
        studentId: bundle.record.beneficiaryId,
        oldValue: previousCutoff,
        newValue: savedCutoff,
        reason: params.auditReason,
      },
      params.tx,
    );
    await this.context.evaluateRisk(
      updatedRecord,
      bundle.englishRecord?.passed ?? null,
      params.tx,
    );

    const warnings = params.forSubmission
      ? detectSharpGradeDrop({
          model: ctx.model,
          version: ctx.version,
          component,
          currentGrade: savedCutoff.grade ?? savedCutoff.cumulativeGrade,
          notGraded: savedCutoff.notGraded,
          existingCutoffs: bundle.cutoffGrades,
        })
      : [];

    return {
      detail: this.context.buildDetail(
        { ...bundle, record: updatedRecord, cutoffGrades: updatedCutoffs },
        ctx.model,
        ctx.version,
      ),
      cutoffGrade: savedCutoff,
      warnings,
    };
  }
}

function buildCutoffFields(
  params: CutoffPayloadParams,
): UpsertCutoffGradeParams {
  return {
    trackingRecordId: params.recordId,
    componentId: params.componentId,
    grade: params.validated.grade,
    cumulativeGrade: params.validated.cumulativeGrade,
    progressPct: params.validated.progressPct,
    gradedOn: params.gradedOn,
    notGraded: params.validated.notGraded,
    notGradedReason: params.validated.notGraded ? params.notGradedReason : null,
    notes: params.notes,
    status: params.status,
    registeredById: params.userId,
    submittedAt: params.submittedAt,
  };
}

function buildPreviewCutoff(
  previous: CutoffGrade | undefined,
  fields: UpsertCutoffGradeParams,
): CutoffGrade {
  const now = new Date();
  return {
    id: previous?.id ?? 'preview-cutoff',
    trackingRecordId: fields.trackingRecordId,
    componentId: fields.componentId,
    grade: fields.grade,
    cumulativeGrade: fields.cumulativeGrade,
    progressPct: fields.progressPct,
    gradedOn: fields.gradedOn,
    notGraded: fields.notGraded,
    notGradedReason: fields.notGradedReason,
    notes: fields.notes,
    status: fields.status,
    correctionReason: previous?.correctionReason ?? null,
    registeredById: fields.registeredById,
    submittedAt: fields.submittedAt,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
  };
}

function mergeCutoff(
  cutoffs: readonly CutoffGrade[],
  saved: CutoffGrade,
): CutoffGrade[] {
  return [...cutoffs.filter((item) => item.id !== saved.id), saved];
}

function mergeCorrectionInput(
  existing: CutoffGrade,
  dto: CorrectCutoffGradeDto,
): CutoffInputValues {
  const hasNewGrade =
    (dto.grade !== undefined && dto.grade !== null) ||
    (dto.cumulativeGrade !== undefined && dto.cumulativeGrade !== null);
  const notGraded = dto.notGraded ?? (hasNewGrade ? false : existing.notGraded);

  return {
    componentId: existing.componentId,
    grade: pickCorrectedValue(dto.grade, existing.grade, notGraded),
    cumulativeGrade: pickCorrectedValue(
      dto.cumulativeGrade,
      existing.cumulativeGrade,
      notGraded,
    ),
    progressPct: pickCorrectedValue(
      dto.progressPct,
      existing.progressPct,
      notGraded,
    ),
    gradedOn: dto.gradedOn !== undefined ? dto.gradedOn : existing.gradedOn,
    notGraded,
    notGradedReason:
      dto.notGradedReason !== undefined
        ? dto.notGradedReason
        : existing.notGradedReason,
    notes: dto.notes !== undefined ? dto.notes : existing.notes,
    observations: dto.observations,
    submit: true,
  };
}

function pickCorrectedValue<T>(
  incoming: T | null | undefined,
  existingValue: T | null,
  notGraded: boolean,
): T | null {
  if (incoming !== undefined) return incoming;
  return notGraded ? null : existingValue;
}
