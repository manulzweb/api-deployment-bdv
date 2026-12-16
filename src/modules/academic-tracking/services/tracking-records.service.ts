import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import {
  BeneficiaryStatus,
  CutoffGradeStatus,
  EnglishMode,
  PeriodStatus,
  Permission,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import { AcademicPeriodsService } from '../../academic-periods/services/academic-periods.service.js';
import { PeriodIesService } from '../../academic-periods/services/period-ies.service.js';
import { ScopeService } from '../../auth/index.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import { GradingModelsService } from '../../grading-models/services/grading-models.service.js';
import {
  CUTOFF_GRADE_AUDIT_ENTITY,
  ENGLISH_RECORD_AUDIT_ENTITY,
  TRACKING_RECORD_AUDIT_ENTITY,
  TRACKING_RECORD_STATUS_CHANGED_EVENT,
  TRACKING_RECORD_UPDATED_EVENT,
  type CutoffGrade,
  type TrackingMutationResult,
  type TrackingRecord,
  type TrackingRecordDetail,
  type TrackingRecordStatusChangedEvent,
  type TrackingRecordUpdatedEvent,
} from '../academic-tracking.types.js';
import { EffectiveGradingModelDao } from '../dao/effective-grading-model.dao.js';
import {
  DuplicateTrackingRecordError,
  TrackingRecordDao,
  type BeneficiaryTarget,
  type TrackingRecordBundle,
} from '../dao/tracking-record.dao.js';
import type { CorrectCutoffGradeDto } from '../dto/correct-cutoff-grade.dto.js';
import type { CreateTrackingRecordDto } from '../dto/create-tracking-record.dto.js';
import type { ReturnTrackingRecordDto } from '../dto/return-tracking-record.dto.js';
import type { UpdateTrackingMetricsDto } from '../dto/update-tracking-metrics.dto.js';
import type { UpsertCutoffGradeDto } from '../dto/upsert-cutoff-grade.dto.js';
import { GradeCalculator } from '../ports/grade-calculator.js';
import { RiskEvaluator } from '../ports/risk-evaluator.js';
import {
  assertAllRequiredCutoffsSubmitted,
  assertComponentInVersion,
  assertCutoffCanBeCorrected,
  assertCutoffNotSubmitted,
  assertEditableRecordStatus,
  assertEnglishUpdateAllowed,
  assertObservationsForRiskOrFailure,
  assertTrackingStatusTransition,
  assertWritablePeriod,
  detectLowAttendanceWarning,
  detectSharpGradeDrop,
  validateCutoffInput,
  type GradingComponent,
} from '../rules/tracking-validation.rules.js';

interface RecordCalculationContext {
  model: GradingModel;
  version: GradingModelVersion;
  component: GradingComponent;
}

/** Orchestrates dynamic tracking sheets, cutoff capture, metrics and state transitions. */
@Injectable()
export class TrackingRecordsService {
  constructor(
    private readonly trackingDao: TrackingRecordDao,
    private readonly effectiveModels: EffectiveGradingModelDao,
    private readonly gradingModels: GradingModelsService,
    private readonly periods: AcademicPeriodsService,
    private readonly periodIes: PeriodIesService,
    private readonly gradeCalculator: GradeCalculator,
    private readonly riskEvaluator: RiskEvaluator,
    private readonly scope: ScopeService,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
    private readonly events: EventPublisher,
  ) {}

  /** Creates a tracking record for an ACTIVE beneficiary in an open period. */
  async create(
    dto: CreateTrackingRecordDto,
    user: AuthUser,
  ): Promise<TrackingRecordDetail> {
    const beneficiary = await this.getAccessibleBeneficiary(
      dto.beneficiaryId,
      user,
    );
    if (beneficiary.status !== BeneficiaryStatus.ACTIVE) {
      throw new ConflictException(
        `Beneficiary "${beneficiary.id}" is ${beneficiary.status}: only ACTIVE beneficiaries can open tracking records.`,
      );
    }

    await this.periods.findOne(dto.periodId);
    assertWritablePeriod(
      await this.periodIes.canWriteGrades({
        periodId: dto.periodId,
        iesId: beneficiary.iesId,
      }),
    );

    const versionId = await this.resolveVersionId(
      beneficiary.iesId,
      beneficiary.programId,
      dto.periodId,
    );
    const bundle = await this.insertTrackingRecord(
      beneficiary,
      dto.periodId,
      versionId,
      user,
    );
    return this.enrichDetail(bundle);
  }

  /**
   * Returns the tracking record for `(beneficiaryId, periodId)`. If missing,
   * dynamically creates it when the user can write grades and the period is open.
   */
  async getOrCreateForPeriod(
    beneficiaryId: string,
    periodId: string,
    user: AuthUser,
  ): Promise<TrackingRecordDetail> {
    const beneficiary = await this.getAccessibleBeneficiary(
      beneficiaryId,
      user,
    );
    const existing = await this.trackingDao.findByBeneficiaryAndPeriod(
      beneficiary.iesId,
      beneficiary.id,
      periodId,
    );
    if (existing) return this.enrichDetail(existing);

    const canAutoCreate =
      user.permissions.includes(Permission.TRACKING_RECORD_CREATE) &&
      beneficiary.status === BeneficiaryStatus.ACTIVE;
    if (!canAutoCreate) {
      throw new NotFoundException(
        `Tracking record for beneficiary "${beneficiaryId}" in period "${periodId}" does not exist.`,
      );
    }

    await this.periods.findOne(periodId);
    const canWrite = await this.periodIes.canWriteGrades({
      periodId,
      iesId: beneficiary.iesId,
    });
    if (!canWrite) {
      throw new NotFoundException(
        `Tracking record for beneficiary "${beneficiaryId}" in period "${periodId}" does not exist.`,
      );
    }

    const versionId = await this.resolveVersionId(
      beneficiary.iesId,
      beneficiary.programId,
      periodId,
    );
    return this.createOrLoadConcurrent(beneficiary, periodId, versionId, user);
  }

  /** Returns a tracking record with its grading model structure and child rows. */
  async findOne(id: string, user: AuthUser): Promise<TrackingRecordDetail> {
    const bundle = await this.getAccessibleBundle(id, user);
    return this.enrichDetail(bundle);
  }

  /** Registers or updates a DRAFT cutoff grade, or submits it as SUBMITTED. */
  async upsertCutoffGrade(
    recordId: string,
    dto: UpsertCutoffGradeDto,
    user: AuthUser,
  ): Promise<TrackingMutationResult> {
    const { current, model, version, period } =
      await this.loadWritableRecordContext(recordId, user);
    const component = assertComponentInVersion(dto.componentId, version);
    assertCutoffNotSubmitted(
      current.cutoffGrades.find((item) => item.componentId === dto.componentId),
    );

    const validated = validateCutoffInput({
      model,
      version,
      component,
      input: dto,
      existingCutoffs: current.cutoffGrades,
      period,
      forSubmission: dto.submit,
    });

    const result = await this.transactions.run(
      current.record.iesId,
      async (tx) => {
        const bundle = await this.reloadEditableBundle(
          current.record.iesId,
          recordId,
          tx,
        );
        const previousCutoff = bundle.cutoffGrades.find(
          (item) => item.componentId === dto.componentId,
        );
        assertCutoffNotSubmitted(previousCutoff);

        const targetStatus = dto.submit
          ? CutoffGradeStatus.SUBMITTED
          : CutoffGradeStatus.DRAFT;
        const previewCutoff: CutoffGrade = {
          id: previousCutoff?.id ?? 'preview-cutoff',
          trackingRecordId: recordId,
          componentId: dto.componentId,
          grade: validated.grade,
          cumulativeGrade: validated.cumulativeGrade,
          progressPct: validated.progressPct,
          gradedOn: dto.gradedOn ?? null,
          notGraded: validated.notGraded,
          notGradedReason: validated.notGraded
            ? (dto.notGradedReason ?? null)
            : null,
          notes: dto.notes ?? null,
          status: targetStatus,
          correctionReason: previousCutoff?.correctionReason ?? null,
          registeredById: user.id,
          submittedAt: dto.submit ? new Date() : null,
          createdAt: previousCutoff?.createdAt ?? new Date(),
          updatedAt: new Date(),
        };
        const previewCalc = this.previewCalculation(
          bundle,
          previewCutoff,
          model,
          version,
        );
        if (dto.submit) {
          assertObservationsForRiskOrFailure({
            academicStatus: previewCalc.academicStatus,
            observations:
              dto.observations !== undefined
                ? dto.observations
                : bundle.record.observations,
          });
        }

        const savedCutoff = await this.trackingDao.upsertCutoffGrade(
          {
            trackingRecordId: recordId,
            componentId: dto.componentId,
            grade: validated.grade,
            cumulativeGrade: validated.cumulativeGrade,
            progressPct: validated.progressPct,
            gradedOn: dto.gradedOn ?? null,
            notGraded: validated.notGraded,
            notGradedReason: validated.notGraded
              ? (dto.notGradedReason ?? null)
              : null,
            notes: dto.notes ?? null,
            status: targetStatus,
            registeredById: user.id,
            submittedAt: dto.submit ? new Date() : null,
          },
          tx,
        );

        return this.finalizeCutoffChange({
          bundle,
          previousCutoff: previousCutoff ?? null,
          savedCutoff,
          context: { model, version, component },
          observationsInput: dto.observations,
          requireObservationsOnRisk: dto.submit,
          auditReason: null,
          userId: user.id,
          tx,
        });
      },
    );

    await this.publishUpdatedEvent(result.detail.record, user.id);
    return result;
  }

  /** Corrects a SUBMITTED cutoff grade with a mandatory reason and audit entry. */
  async correctCutoffGrade(
    recordId: string,
    cutoffId: string,
    dto: CorrectCutoffGradeDto,
    user: AuthUser,
  ): Promise<TrackingMutationResult> {
    const { current, model, version, period } =
      await this.loadWritableRecordContext(recordId, user);
    const existing = current.cutoffGrades.find((item) => item.id === cutoffId);
    assertCutoffCanBeCorrected(existing, dto.correctionReason);
    const component = assertComponentInVersion(existing.componentId, version);

    const merged = mergeCorrectionInput(existing, dto);
    const validated = validateCutoffInput({
      model,
      version,
      component,
      input: merged,
      existingCutoffs: current.cutoffGrades,
      period,
      forSubmission: true,
    });

    const result = await this.transactions.run(
      current.record.iesId,
      async (tx) => {
        const bundle = await this.reloadEditableBundle(
          current.record.iesId,
          recordId,
          tx,
        );
        const latestExisting = bundle.cutoffGrades.find(
          (item) => item.id === cutoffId,
        );
        assertCutoffCanBeCorrected(latestExisting, dto.correctionReason);

        const previewCalc = this.previewCalculation(
          bundle,
          {
            ...latestExisting,
            grade: validated.grade,
            cumulativeGrade: validated.cumulativeGrade,
            progressPct: validated.progressPct,
            notGraded: validated.notGraded,
            status: CutoffGradeStatus.SUBMITTED,
          },
          model,
          version,
        );
        assertObservationsForRiskOrFailure({
          academicStatus: previewCalc.academicStatus,
          observations:
            dto.observations !== undefined
              ? dto.observations
              : bundle.record.observations,
        });

        const savedCutoff = await this.trackingDao.correctCutoffGrade(
          {
            cutoffGradeId: cutoffId,
            grade: validated.grade,
            cumulativeGrade: validated.cumulativeGrade,
            progressPct: validated.progressPct,
            gradedOn: merged.gradedOn ?? null,
            notGraded: validated.notGraded,
            notGradedReason: validated.notGraded
              ? (merged.notGradedReason ?? null)
              : null,
            notes: merged.notes ?? null,
            correctionReason: dto.correctionReason,
            registeredById: user.id,
            submittedAt: new Date(),
          },
          tx,
        );

        return this.finalizeCutoffChange({
          bundle,
          previousCutoff: latestExisting,
          savedCutoff,
          context: { model, version, component },
          observationsInput: dto.observations,
          requireObservationsOnRisk: true,
          auditReason: dto.correctionReason,
          userId: user.id,
          tx,
        });
      },
    );

    await this.publishUpdatedEvent(result.detail.record, user.id);
    return result;
  }

  /** Updates attendance, failed subjects, merits, observations and conditional English. */
  async updateMetrics(
    recordId: string,
    dto: UpdateTrackingMetricsDto,
    user: AuthUser,
  ): Promise<TrackingMutationResult> {
    const { current, model, version } = await this.loadWritableRecordContext(
      recordId,
      user,
    );
    assertEnglishUpdateAllowed(version, dto.englishRecord);
    const englishPayload = resolveEnglishPayload(version, dto.englishRecord);

    const result = await this.transactions.run(
      current.record.iesId,
      async (tx) => {
        const bundle = await this.reloadEditableBundle(
          current.record.iesId,
          recordId,
          tx,
        );
        const calc = this.gradeCalculator.calculate({
          model,
          version,
          cutoffGrades: bundle.cutoffGrades,
          attendancePct:
            dto.attendancePct !== undefined
              ? dto.attendancePct
              : bundle.record.attendancePct,
          failedSubjects:
            dto.failedSubjects !== undefined
              ? dto.failedSubjects
              : bundle.record.failedSubjects,
        });

        const updatedBundle = await this.trackingDao.updateMetrics(
          bundle.record.iesId,
          recordId,
          {
            ...(dto.attendancePct !== undefined && {
              attendancePct: dto.attendancePct,
            }),
            ...(dto.failedSubjects !== undefined && {
              failedSubjects: dto.failedSubjects,
            }),
            ...(dto.merits !== undefined && { merits: dto.merits }),
            ...(dto.observations !== undefined && {
              observations: dto.observations,
            }),
            ...(dto.recommendations !== undefined && {
              recommendations: dto.recommendations,
            }),
            ...(englishPayload !== undefined && {
              englishRecord: englishPayload,
            }),
            academicStatus: calc.academicStatus,
          },
          tx,
        );

        await this.recordMetricAuditLogs(
          bundle,
          updatedBundle,
          englishPayload !== undefined,
          user.id,
          tx,
        );
        await this.evaluateRisk(
          updatedBundle.record,
          updatedBundle.englishRecord?.passed ?? null,
          tx,
        );

        return {
          detail: {
            record: updatedBundle.record,
            model,
            version,
            cutoffGrades: sortCutoffsByVersion(
              updatedBundle.cutoffGrades,
              version,
            ),
            englishRecord: updatedBundle.englishRecord,
          },
          warnings: detectLowAttendanceWarning(
            version,
            updatedBundle.record.attendancePct,
          ),
        };
      },
    );

    await this.publishUpdatedEvent(result.detail.record, user.id);
    return result;
  }

  /** Submits a tracking record for Secretariat closure review (`CLOSURE_REQUESTED`). */
  async requestClosure(
    recordId: string,
    user: AuthUser,
  ): Promise<TrackingRecordDetail> {
    const current = await this.getAccessibleBundle(recordId, user);
    assertWritablePeriod(
      await this.periodIes.canWriteGrades({
        periodId: current.record.periodId,
        iesId: current.record.iesId,
      }),
    );
    return this.transitionStatus({
      current,
      targetStatus: TrackingRecordStatus.CLOSURE_REQUESTED,
      validateCompleteness: true,
      closedAt: undefined,
      returnComment: undefined,
      reason: null,
      userId: user.id,
    });
  }

  /** Approves and locks a tracking record (`CLOSURE_REQUESTED` -> `CLOSED`). */
  async close(recordId: string, user: AuthUser): Promise<TrackingRecordDetail> {
    const current = await this.getAccessibleBundle(recordId, user);
    await this.assertPeriodNotGloballyClosed(current.record.periodId);
    return this.transitionStatus({
      current,
      targetStatus: TrackingRecordStatus.CLOSED,
      validateCompleteness: true,
      closedAt: new Date(),
      returnComment: undefined,
      reason: null,
      userId: user.id,
    });
  }

  /** Returns a tracking record to the IES operator for correction with a mandatory reason. */
  async returnForCorrection(
    recordId: string,
    dto: ReturnTrackingRecordDto,
    user: AuthUser,
  ): Promise<TrackingRecordDetail> {
    const current = await this.getAccessibleBundle(recordId, user);
    await this.assertPeriodNotGloballyClosed(current.record.periodId);
    return this.transitionStatus({
      current,
      targetStatus: TrackingRecordStatus.CORRECTION_PENDING,
      validateCompleteness: false,
      closedAt: null,
      returnComment: dto.reason,
      reason: dto.reason,
      userId: user.id,
    });
  }

  private previewCalculation(
    bundle: TrackingRecordBundle,
    candidateCutoff: CutoffGrade,
    model: GradingModel,
    version: GradingModelVersion,
  ) {
    const mergedCutoffs = sortCutoffsByVersion(
      mergeCutoff(bundle.cutoffGrades, candidateCutoff),
      version,
    );
    return this.gradeCalculator.calculate({
      model,
      version,
      cutoffGrades: mergedCutoffs,
      attendancePct: bundle.record.attendancePct,
      failedSubjects: bundle.record.failedSubjects,
    });
  }

  private async finalizeCutoffChange(params: {
    bundle: TrackingRecordBundle;
    previousCutoff: CutoffGrade | null;
    savedCutoff: CutoffGrade;
    context: RecordCalculationContext;
    observationsInput: string | undefined;
    requireObservationsOnRisk: boolean;
    auditReason: string | null;
    userId: string;
    tx: Transaction;
  }): Promise<TrackingMutationResult> {
    const {
      bundle,
      previousCutoff,
      savedCutoff,
      context,
      observationsInput,
      requireObservationsOnRisk,
      auditReason,
      userId,
      tx,
    } = params;
    const { model, version, component } = context;

    const updatedCutoffs = sortCutoffsByVersion(
      mergeCutoff(bundle.cutoffGrades, savedCutoff),
      version,
    );
    const calc = this.gradeCalculator.calculate({
      model,
      version,
      cutoffGrades: updatedCutoffs,
      attendancePct: bundle.record.attendancePct,
      failedSubjects: bundle.record.failedSubjects,
    });

    const effectiveObservations =
      observationsInput !== undefined
        ? observationsInput
        : bundle.record.observations;
    if (requireObservationsOnRisk) {
      assertObservationsForRiskOrFailure({
        academicStatus: calc.academicStatus,
        observations: effectiveObservations,
      });
    }

    const updatedRecord = await this.trackingDao.updateComputedFields(
      bundle.record.iesId,
      bundle.record.id,
      {
        ...calc,
        ...(observationsInput !== undefined && {
          observations: observationsInput,
        }),
      },
      tx,
    );

    await this.audit.record(
      {
        userId,
        action: previousCutoff ? 'UPDATE' : 'CREATE',
        entity: CUTOFF_GRADE_AUDIT_ENTITY,
        entityId: savedCutoff.id,
        iesId: bundle.record.iesId,
        studentId: bundle.record.beneficiaryId,
        oldValue: previousCutoff,
        newValue: savedCutoff,
        reason: auditReason,
      },
      tx,
    );

    await this.evaluateRisk(
      updatedRecord,
      bundle.englishRecord?.passed ?? null,
      tx,
    );

    const warnings = detectSharpGradeDrop({
      model,
      version,
      component,
      currentGrade: savedCutoff.grade ?? savedCutoff.cumulativeGrade,
      notGraded: savedCutoff.notGraded,
      existingCutoffs: bundle.cutoffGrades,
    });

    return {
      detail: {
        record: updatedRecord,
        model,
        version,
        cutoffGrades: updatedCutoffs,
        englishRecord: bundle.englishRecord,
      },
      cutoffGrade: savedCutoff,
      warnings,
    };
  }

  private async transitionStatus(params: {
    current: TrackingRecordBundle;
    targetStatus: TrackingRecordStatus;
    validateCompleteness: boolean;
    closedAt: Date | null | undefined;
    returnComment: string | undefined;
    reason: string | null;
    userId: string;
  }): Promise<TrackingRecordDetail> {
    const {
      current,
      targetStatus,
      validateCompleteness,
      closedAt,
      returnComment,
      reason,
      userId,
    } = params;
    const { model, version } = await this.gradingModels.findVersion(
      current.record.versionId,
    );

    const updated = await this.transactions.run(
      current.record.iesId,
      async (tx) => {
        const bundle = await this.reloadBundle(
          current.record.iesId,
          current.record.id,
          tx,
        );
        assertTrackingStatusTransition({
          from: bundle.record.status,
          to: targetStatus,
          reason,
        });
        if (validateCompleteness) {
          assertAllRequiredCutoffsSubmitted(version, bundle.cutoffGrades);
          assertObservationsForRiskOrFailure({
            academicStatus: bundle.record.academicStatus,
            observations: bundle.record.observations,
          });
        }

        const next = await this.trackingDao.updateStatus(
          bundle.record.iesId,
          bundle.record.id,
          {
            status: targetStatus,
            ...(returnComment !== undefined && { returnComment }),
            ...(closedAt !== undefined && { closedAt }),
          },
          tx,
        );
        await this.audit.record(
          {
            userId,
            action: 'STATUS_CHANGE',
            entity: TRACKING_RECORD_AUDIT_ENTITY,
            entityId: bundle.record.id,
            iesId: bundle.record.iesId,
            studentId: bundle.record.beneficiaryId,
            oldValue: { status: bundle.record.status },
            newValue: {
              status: next.status,
              returnComment: next.returnComment,
              closedAt: next.closedAt,
            },
            reason,
          },
          tx,
        );
        await this.evaluateRisk(next, bundle.englishRecord?.passed ?? null, tx);

        return {
          record: next,
          model,
          version,
          cutoffGrades: sortCutoffsByVersion(bundle.cutoffGrades, version),
          englishRecord: bundle.englishRecord,
        };
      },
    );

    await this.publishStatusChangedEvent(
      updated.record,
      current.record.status,
      reason,
      userId,
    );
    return updated;
  }

  private async loadWritableRecordContext(recordId: string, user: AuthUser) {
    const current = await this.getAccessibleBundle(recordId, user);
    assertWritablePeriod(
      await this.periodIes.canWriteGrades({
        periodId: current.record.periodId,
        iesId: current.record.iesId,
      }),
    );
    assertEditableRecordStatus(current.record.status);

    const [{ model, version }, period] = await Promise.all([
      this.gradingModels.findVersion(current.record.versionId),
      this.periods.findOne(current.record.periodId),
    ]);
    return { current, model, version, period };
  }

  private async recordMetricAuditLogs(
    previous: TrackingRecordBundle,
    updated: TrackingRecordBundle,
    englishUpdated: boolean,
    userId: string,
    tx: Transaction,
  ): Promise<void> {
    await this.audit.record(
      {
        userId,
        action: 'UPDATE',
        entity: TRACKING_RECORD_AUDIT_ENTITY,
        entityId: updated.record.id,
        iesId: updated.record.iesId,
        studentId: updated.record.beneficiaryId,
        oldValue: previous.record,
        newValue: updated.record,
      },
      tx,
    );

    if (englishUpdated && updated.englishRecord !== null) {
      await this.audit.record(
        {
          userId,
          action: previous.englishRecord ? 'UPDATE' : 'CREATE',
          entity: ENGLISH_RECORD_AUDIT_ENTITY,
          entityId: updated.englishRecord.id,
          iesId: updated.record.iesId,
          studentId: updated.record.beneficiaryId,
          oldValue: previous.englishRecord,
          newValue: updated.englishRecord,
        },
        tx,
      );
    }
  }

  private async createOrLoadConcurrent(
    beneficiary: BeneficiaryTarget,
    periodId: string,
    versionId: string,
    user: AuthUser,
  ): Promise<TrackingRecordDetail> {
    try {
      const created = await this.insertTrackingRecord(
        beneficiary,
        periodId,
        versionId,
        user,
      );
      return this.enrichDetail(created);
    } catch (error) {
      if (error instanceof ConflictException) {
        const concurrent = await this.trackingDao.findByBeneficiaryAndPeriod(
          beneficiary.iesId,
          beneficiary.id,
          periodId,
        );
        if (concurrent) return this.enrichDetail(concurrent);
      }
      throw error;
    }
  }

  private async getAccessibleBeneficiary(
    beneficiaryId: string,
    user: AuthUser,
  ): Promise<BeneficiaryTarget> {
    const beneficiary =
      await this.trackingDao.findBeneficiaryTarget(beneficiaryId);
    if (!beneficiary) {
      throw new NotFoundException(
        `Beneficiary "${beneficiaryId}" does not exist.`,
      );
    }
    await this.scope.assertStudentAccess(user, beneficiary);
    return beneficiary;
  }

  private async getAccessibleBundle(
    id: string,
    user: AuthUser,
  ): Promise<TrackingRecordBundle> {
    const bundle = await this.trackingDao.findById(id);
    if (!bundle) {
      throw new NotFoundException(`Tracking record "${id}" does not exist.`);
    }
    await this.scope.assertStudentAccess(user, {
      id: bundle.record.beneficiaryId,
      iesId: bundle.record.iesId,
    });
    return bundle;
  }

  private async reloadBundle(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<TrackingRecordBundle> {
    const bundle = await this.trackingDao.findByIdInIes(iesId, id, tx);
    if (!bundle) {
      throw new NotFoundException(`Tracking record "${id}" does not exist.`);
    }
    return bundle;
  }

  private async reloadEditableBundle(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<TrackingRecordBundle> {
    const bundle = await this.reloadBundle(iesId, id, tx);
    assertEditableRecordStatus(bundle.record.status);
    return bundle;
  }

  private async resolveVersionId(
    iesId: string,
    programId: string,
    periodId: string,
  ): Promise<string> {
    const versionId = await this.effectiveModels.findEffectiveVersionId({
      iesId,
      programId,
      periodId,
    });
    if (!versionId) {
      throw new ConflictException(
        `No published grading model is assigned to IES "${iesId}" and program "${programId}" for period "${periodId}".`,
      );
    }
    return versionId;
  }

  private async insertTrackingRecord(
    beneficiary: BeneficiaryTarget,
    periodId: string,
    versionId: string,
    user: AuthUser,
  ): Promise<TrackingRecordBundle> {
    try {
      return await this.transactions.run(beneficiary.iesId, async (tx) => {
        const created = await this.trackingDao.create(
          {
            iesId: beneficiary.iesId,
            beneficiaryId: beneficiary.id,
            periodId,
            programId: beneficiary.programId,
            semester: beneficiary.currentSemester,
            versionId,
          },
          tx,
        );
        await this.audit.record(
          {
            userId: user.id,
            action: 'CREATE',
            entity: TRACKING_RECORD_AUDIT_ENTITY,
            entityId: created.record.id,
            iesId: beneficiary.iesId,
            studentId: beneficiary.id,
            newValue: created.record,
          },
          tx,
        );
        return created;
      });
    } catch (error) {
      if (error instanceof DuplicateTrackingRecordError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  private async enrichDetail(
    bundle: TrackingRecordBundle,
  ): Promise<TrackingRecordDetail> {
    const { model, version } = await this.gradingModels.findVersion(
      bundle.record.versionId,
    );
    return {
      record: bundle.record,
      model,
      version,
      cutoffGrades: sortCutoffsByVersion(bundle.cutoffGrades, version),
      englishRecord: bundle.englishRecord,
    };
  }

  private async assertPeriodNotGloballyClosed(periodId: string): Promise<void> {
    const period: AcademicPeriod = await this.periods.findOne(periodId);
    if (period.status === PeriodStatus.CLOSED) {
      throw new ConflictException(
        `Academic period "${period.code}" is CLOSED and cannot change tracking records.`,
      );
    }
  }

  private evaluateRisk(
    record: TrackingRecord,
    englishPassed: boolean | null,
    tx: Transaction,
  ): Promise<void> {
    return this.riskEvaluator.evaluateAcademicRisk(
      {
        iesId: record.iesId,
        trackingRecordId: record.id,
        beneficiaryId: record.beneficiaryId,
        periodId: record.periodId,
        estimatedGrade: record.estimatedGrade,
        finalGrade: record.finalGrade,
        normalizedGrade: record.normalizedGrade,
        academicStatus: record.academicStatus,
        attendancePct: record.attendancePct,
        failedSubjects: record.failedSubjects,
        englishPassed,
        versionId: record.versionId,
      },
      tx,
    );
  }

  private async publishUpdatedEvent(
    record: TrackingRecord,
    userId: string,
  ): Promise<void> {
    const payload: TrackingRecordUpdatedEvent = {
      trackingRecordId: record.id,
      iesId: record.iesId,
      beneficiaryId: record.beneficiaryId,
      periodId: record.periodId,
      estimatedGrade: record.estimatedGrade,
      finalGrade: record.finalGrade,
      normalizedGrade: record.normalizedGrade,
      academicStatus: record.academicStatus,
      userId,
    };
    await this.events.publish(TRACKING_RECORD_UPDATED_EVENT, payload);
  }

  private async publishStatusChangedEvent(
    record: TrackingRecord,
    previousStatus: TrackingRecordStatus,
    reason: string | null,
    userId: string,
  ): Promise<void> {
    const payload: TrackingRecordStatusChangedEvent = {
      trackingRecordId: record.id,
      iesId: record.iesId,
      beneficiaryId: record.beneficiaryId,
      periodId: record.periodId,
      previousStatus,
      newStatus: record.status,
      reason,
      userId,
    };
    await this.events.publish(TRACKING_RECORD_STATUS_CHANGED_EVENT, payload);
  }
}

function sortCutoffsByVersion(
  cutoffs: readonly CutoffGrade[],
  version: GradingModelVersion,
): CutoffGrade[] {
  const positions = new Map(
    version.components.map((component) => [component.id, component.position]),
  );
  return [...cutoffs].sort(
    (a, b) =>
      (positions.get(a.componentId) ?? 0) - (positions.get(b.componentId) ?? 0),
  );
}

function mergeCutoff(
  cutoffs: readonly CutoffGrade[],
  saved: CutoffGrade,
): CutoffGrade[] {
  const remaining = cutoffs.filter((item) => item.id !== saved.id);
  return [...remaining, saved];
}

function mergeCorrectionInput(
  existing: CutoffGrade,
  dto: CorrectCutoffGradeDto,
) {
  const hasNewGrade =
    (dto.grade !== undefined && dto.grade !== null) ||
    (dto.cumulativeGrade !== undefined && dto.cumulativeGrade !== null);
  const notGraded = dto.notGraded ?? (hasNewGrade ? false : existing.notGraded);

  return {
    componentId: existing.componentId,
    grade:
      dto.grade !== undefined ? dto.grade : notGraded ? null : existing.grade,
    cumulativeGrade:
      dto.cumulativeGrade !== undefined
        ? dto.cumulativeGrade
        : notGraded
          ? null
          : existing.cumulativeGrade,
    progressPct:
      dto.progressPct !== undefined
        ? dto.progressPct
        : notGraded
          ? null
          : existing.progressPct,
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

function resolveEnglishPayload(
  version: {
    englishMode: EnglishMode;
    englishPassingGrade: number | null;
  },
  input: UpdateTrackingMetricsDto['englishRecord'],
) {
  if (!input) return undefined;
  if (!input.applies) {
    return {
      applies: false,
      grade: null,
      passed: null,
      languageLevel: null,
    };
  }
  const grade = input.grade ?? null;
  let passed = input.passed ?? null;
  if (
    passed === null &&
    grade !== null &&
    version.englishPassingGrade !== null
  ) {
    passed = grade >= version.englishPassingGrade;
  }
  return {
    applies: true,
    grade,
    passed,
    languageLevel: input.languageLevel ?? null,
  };
}
