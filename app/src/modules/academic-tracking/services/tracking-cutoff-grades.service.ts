import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { CutoffGradeStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  TrackingMutationResult,
  TrackingRecord,
} from '../academic-tracking.types.js';
import { CutoffGradeDao } from '../dao/cutoff-grade.dao.js';
import type { CorrectCutoffGradeDto } from '../dto/correct-cutoff-grade.dto.js';
import type { UpsertCutoffGradeDto } from '../dto/upsert-cutoff-grade.dto.js';
import {
  buildCutoffFields,
  buildPreviewCutoff,
  mergeCorrectionInput,
} from '../rules/cutoff-grade-values.js';
import {
  assertComponentInVersion,
  assertCutoffCanBeCorrected,
  assertCutoffNotSubmitted,
  validateCutoffInput,
} from '../rules/tracking-validation.rules.js';
import {
  CutoffChangeService,
  type CutoffChange,
  type CutoffContext,
} from './cutoff-change.service.js';
import { TrackingContextService } from './tracking-context.service.js';
import { TrackingEvents } from './tracking-events.service.js';
import { TrackingModelsService } from './tracking-models.service.js';

/** The record a cutoff belongs to and who changes it. */
interface CutoffTarget {
  iesId: string;
  recordId: string;
  userId: string;
  ctx: CutoffContext;
}

/** Captures DRAFT/SUBMITTED cutoff grades and handles locked corrections. */
@Injectable()
export class TrackingCutoffGradesService {
  constructor(
    private readonly cutoffDao: CutoffGradeDao,
    private readonly context: TrackingContextService,
    private readonly models: TrackingModelsService,
    private readonly changes: CutoffChangeService,
    private readonly events: TrackingEvents,
  ) {}

  /** Registers or updates a DRAFT cutoff grade, or submits it as SUBMITTED. */
  upsertCutoffGrade(
    recordId: string,
    dto: UpsertCutoffGradeDto,
    user: AuthUser,
  ): Promise<TrackingMutationResult> {
    return this.write(recordId, user, (target, tx) =>
      this.executeUpsert(target, dto, tx),
    );
  }

  /** Corrects a SUBMITTED cutoff grade with a mandatory reason and audit entry. */
  correctCutoffGrade(
    recordId: string,
    cutoffId: string,
    dto: CorrectCutoffGradeDto,
    user: AuthUser,
  ): Promise<TrackingMutationResult> {
    return this.write(recordId, user, (target, tx) =>
      this.executeCorrection(target, cutoffId, dto, tx),
    );
  }

  private async write(
    recordId: string,
    user: AuthUser,
    work: (
      target: CutoffTarget,
      tx: Transaction,
    ) => Promise<TrackingMutationResult>,
  ): Promise<TrackingMutationResult> {
    const { record } = await this.context.getAccessibleBundle(recordId, user);
    const { iesId, periodId } = record;
    await this.context.assertWritableForIes(periodId, iesId);
    const ctx = await this.loadContext(record);

    const target = { iesId, recordId, userId: user.id, ctx };
    const result = await this.context.writeInPeriod(record, (tx) =>
      work(target, tx),
    );
    await this.events.updated(result.detail.record, user.id);
    return result;
  }

  private async loadContext(record: TrackingRecord): Promise<CutoffContext> {
    const [{ model, version }, period] = await Promise.all([
      this.models.findVersion(record.versionId),
      this.context.findPeriod(record.periodId),
    ]);
    return { model, version, period };
  }

  private async executeUpsert(
    { iesId, recordId, userId, ctx }: CutoffTarget,
    dto: UpsertCutoffGradeDto,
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
    const change: CutoffChange = {
      bundle,
      previous: previous ?? null,
      component,
      ctx,
      observations: dto.observations,
      forSubmission: dto.submit,
      auditReason: null,
      userId,
    };
    this.changes.assertObservations(
      change,
      buildPreviewCutoff(previous, fields),
    );
    const saved = await this.cutoffDao.upsertCutoffGrade(fields, tx);
    return this.changes.apply(change, saved, tx);
  }

  private async executeCorrection(
    { iesId, recordId, userId, ctx }: CutoffTarget,
    cutoffId: string,
    dto: CorrectCutoffGradeDto,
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
    const submittedAt = new Date();
    const fields = buildCutoffFields({
      recordId,
      componentId: existing.componentId,
      validated,
      gradedOn: merged.gradedOn ?? null,
      notGradedReason: merged.notGradedReason ?? null,
      notes: merged.notes ?? null,
      status: CutoffGradeStatus.SUBMITTED,
      userId,
      submittedAt,
    });
    const change: CutoffChange = {
      bundle,
      previous: existing,
      component,
      ctx,
      observations: dto.observations,
      forSubmission: true,
      auditReason: dto.correctionReason,
      userId,
    };
    this.changes.assertObservations(
      change,
      buildPreviewCutoff(existing, fields),
    );
    const saved = await this.cutoffDao.correctCutoffGrade(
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
        submittedAt,
      },
      tx,
    );
    return this.changes.apply(change, saved, tx);
  }
}
