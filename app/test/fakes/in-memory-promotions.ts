import { randomUUID } from 'node:crypto';
import type { PageRows } from '../../src/common/dto/page.js';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import {
  AcademicStatus,
  BeneficiaryStatus,
  PeriodStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  TrackingRecordStatus,
} from '../../src/common/enums/index.js';
import type { PeriodState } from '../../src/database/hold-period.js';
import type { AcademicPeriod } from '../../src/modules/academic-periods/academic-periods.types.js';
import type { InMemoryTrackingRecordDao } from './in-memory-tracking.js';
import type { InMemoryBeneficiaryDao } from './beneficiary-fakes.js';
import type {
  AdjustPromotionEvaluationData,
  IesPromotionTarget,
  PromotionCandidateData,
  PromotionEvaluationDao,
  PromotionEvaluationFilter,
  UpsertPromotionEvaluationData,
} from '../../src/modules/promotions/dao/promotion-evaluation.dao.js';
import type {
  CreatePromotionExceptionData,
  PromotionExceptionDao,
  PromotionExceptionFilter,
  ReviewPromotionExceptionData,
} from '../../src/modules/promotions/dao/promotion-exception.dao.js';
import {
  PromotionDao,
  type CreatePromotionData,
  type PromotionFilter,
} from '../../src/modules/promotions/dao/promotion.dao.js';
import {
  DuplicatePromotionError,
  DuplicatePromotionExceptionError,
} from '../../src/modules/promotions/promotions.errors.js';
import type {
  Promotion,
  PromotionEvaluation,
  PromotionEvaluationItem,
  PromotionException,
  PromotionExceptionItem,
  PromotionItem,
} from '../../src/modules/promotions/promotions.types.js';

interface SeededBeneficiary {
  id: string;
  iesId: string;
  fullName: string;
  documentNumber: string;
  programId: string;
  currentSemester: number;
  status: BeneficiaryStatus;
}

interface SeededTracking {
  id: string;
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  versionId: string;
  status: TrackingRecordStatus;
  finalGrade: number | null;
  normalizedGrade: number | null;
  academicStatus: AcademicStatus | null;
  failedSubjects: number | null;
  attendancePct: number | null;
  englishPassed: boolean | null;
}

/**
 * In-memory double of the three promotion DAOs, which read each other's rows
 * (unit and HTTP E2E tests).
 * Can stand alone via `seed*` helpers or mirror live `InMemoryBeneficiaryDao` / `InMemoryTrackingRecordDao`.
 */
export class InMemoryPromotionDao
  extends PromotionDao
  implements PromotionEvaluationDao, PromotionExceptionDao
{
  readonly iesTargets = new Map<string, IesPromotionTarget>();
  readonly programs = new Map<
    string,
    { id: string; name: string; durationSemesters: number }
  >();
  readonly periods = new Map<string, AcademicPeriod>();
  readonly beneficiaries = new Map<string, SeededBeneficiary>();
  readonly trackingRecords = new Map<string, SeededTracking>();
  readonly selfReports = new Set<string>();
  readonly evaluations = new Map<string, PromotionEvaluation>();
  readonly exceptions = new Map<string, PromotionException>();
  readonly promotions = new Map<string, Promotion>();

  private liveBeneficiaries?: InMemoryBeneficiaryDao;
  private liveTracking?: InMemoryTrackingRecordDao;

  attachLiveStores(params: {
    beneficiaries: InMemoryBeneficiaryDao;
    tracking: InMemoryTrackingRecordDao;
  }): void {
    this.liveBeneficiaries = params.beneficiaries;
    this.liveTracking = params.tracking;
  }

  seedIes(target: IesPromotionTarget): void {
    this.iesTargets.set(target.id, target);
  }

  seedProgram(program: {
    id: string;
    name: string;
    durationSemesters: number;
  }): void {
    this.programs.set(program.id, program);
  }

  seedPeriod(period: AcademicPeriod): void {
    this.periods.set(period.id, period);
  }

  seedBeneficiary(beneficiary: SeededBeneficiary): void {
    this.beneficiaries.set(beneficiary.id, beneficiary);
  }

  seedTrackingRecord(record: SeededTracking): void {
    this.trackingRecords.set(record.id, record);
  }

  seedSelfReport(beneficiaryId: string, periodId: string): void {
    this.selfReports.add(`${beneficiaryId}::${periodId}`);
  }

  async findAllIesWithSchemas(): Promise<IesPromotionTarget[]> {
    return [...this.iesTargets.values()];
  }

  async findEvaluationCandidatesInIes(
    iesId: string,
    periodId: string,
    beneficiaryIds?: string[],
  ): Promise<PromotionCandidateData[]> {
    const idSet = beneficiaryIds ? new Set(beneficiaryIds) : null;
    const allBeneficiaries = this.listBeneficiaries(iesId);

    const out: PromotionCandidateData[] = [];
    for (const beneficiary of allBeneficiaries) {
      if (beneficiary.iesId !== iesId) continue;
      if (idSet && !idSet.has(beneficiary.id)) continue;

      const program = this.programs.get(beneficiary.programId);
      const tr = await this.findTrackingByBeneficiaryAndPeriod(
        iesId,
        beneficiary.id,
        periodId,
      );
      const saved = [...this.promotions.values()].find(
        (item) =>
          item.beneficiaryId === beneficiary.id && item.periodId === periodId,
      );
      const isNamedAndPromoted = idSet !== null && saved !== undefined;
      if (
        beneficiary.status !== BeneficiaryStatus.ACTIVE &&
        !isNamedAndPromoted
      )
        continue;

      out.push({
        iesId,
        beneficiaryId: beneficiary.id,
        beneficiaryName: beneficiary.fullName,
        documentNumber: beneficiary.documentNumber,
        beneficiaryStatus: beneficiary.status,
        programId: beneficiary.programId,
        programName: program?.name ?? 'Program',
        currentSemester: beneficiary.currentSemester,
        programDurationSemesters:
          program?.durationSemesters ?? beneficiary.currentSemester,
        tracking: tr
          ? {
              id: tr.id,
              versionId: tr.versionId,
              status: tr.status,
              finalGrade: tr.finalGrade,
              normalizedGrade: tr.normalizedGrade,
              academicStatus: tr.academicStatus,
              failedSubjects: tr.failedSubjects,
              attendancePct: tr.attendancePct,
              englishPassed: tr.englishPassed,
            }
          : null,
        promotionResult: saved?.result ?? null,
      });
    }
    return out;
  }

  async holdPeriod({ periodId }: { periodId: string }): Promise<PeriodState> {
    const status = this.periods.get(periodId)?.status ?? PeriodStatus.CLOSED;
    return { status, closedForIes: false };
  }

  // One process and no transactions: nothing to take turns for.
  lockEvaluationsInIes(): Promise<void> {
    return Promise.resolve();
  }

  async upsertEvaluationInIes(
    iesId: string,
    data: UpsertPromotionEvaluationData,
  ): Promise<PromotionEvaluation> {
    const now = new Date();
    const existing = [...this.evaluations.values()].find(
      (item) =>
        item.iesId === iesId &&
        item.beneficiaryId === data.beneficiaryId &&
        item.periodId === data.periodId,
    );

    if (!existing) {
      const created: PromotionEvaluation = {
        id: randomUUID(),
        iesId,
        beneficiaryId: data.beneficiaryId,
        periodId: data.periodId,
        trackingRecordId: data.trackingRecordId,
        currentSemester: data.currentSemester,
        programDurationSemesters: data.programDurationSemesters,
        computedClassification: data.computedClassification,
        effectiveClassification: data.computedClassification,
        evaluatedRules: data.evaluatedRules,
        manualAdjustmentReason: null,
        adjustedById: null,
        adjustedAt: null,
        evaluatedAt: now,
        updatedAt: now,
      };
      this.evaluations.set(created.id, created);
      return created;
    }

    const updated: PromotionEvaluation = {
      ...existing,
      trackingRecordId: data.trackingRecordId,
      currentSemester: data.currentSemester,
      programDurationSemesters: data.programDurationSemesters,
      computedClassification: data.computedClassification,
      ...(existing.manualAdjustmentReason === null && {
        effectiveClassification: data.computedClassification,
      }),
      evaluatedRules: data.evaluatedRules,
      evaluatedAt: now,
      updatedAt: now,
    };
    this.evaluations.set(updated.id, updated);
    return updated;
  }

  async findEvaluationById(
    id: string,
  ): Promise<PromotionEvaluationItem | null> {
    const evaluation = this.evaluations.get(id);
    return evaluation ? this.enrichEvaluation(evaluation) : null;
  }

  async findEvaluationForUpdate(
    iesId: string,
    id: string,
  ): Promise<PromotionEvaluation | null> {
    const evaluation = this.evaluations.get(id);
    return evaluation?.iesId === iesId ? evaluation : null;
  }

  async findEvaluationByBeneficiaryAndPeriodForUpdate(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
  ): Promise<PromotionEvaluation | null> {
    return (
      [...this.evaluations.values()].find(
        (item) =>
          item.iesId === iesId &&
          item.beneficiaryId === beneficiaryId &&
          item.periodId === periodId,
      ) ?? null
    );
  }

  async updateEvaluationAdjustment(
    iesId: string,
    id: string,
    data: AdjustPromotionEvaluationData,
  ): Promise<PromotionEvaluation> {
    const existing = this.evaluations.get(id);
    if (existing?.iesId !== iesId) throw new Error(`Missing evaluation ${id}`);
    const updated: PromotionEvaluation = {
      ...existing,
      effectiveClassification: data.effectiveClassification,
      manualAdjustmentReason: data.manualAdjustmentReason,
      adjustedById: data.adjustedById,
      adjustedAt: data.adjustedAt,
      updatedAt: new Date(),
    };
    this.evaluations.set(id, updated);
    return updated;
  }

  async findEvaluationsConsolidated(
    filter: PromotionEvaluationFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<PromotionEvaluationItem>> {
    const enriched = (
      await Promise.all(
        [...this.evaluations.values()].map((item) =>
          this.enrichEvaluation(item),
        ),
      )
    )
      .filter((item) => matchesEvaluationFilter(item, filter))
      .sort((a, b) => a.beneficiaryName.localeCompare(b.beneficiaryName));

    return pageSlice(enriched, page, limit);
  }

  async createExceptionInIes(
    iesId: string,
    data: CreatePromotionExceptionData,
  ): Promise<PromotionException> {
    const dup = await this.findExceptionByBeneficiaryAndPeriod(
      iesId,
      data.beneficiaryId,
      data.periodId,
    );
    if (dup) {
      throw new DuplicatePromotionExceptionError(
        data.beneficiaryId,
        data.periodId,
      );
    }
    const now = new Date();
    const created: PromotionException = {
      id: randomUUID(),
      iesId,
      evaluationId: data.evaluationId,
      beneficiaryId: data.beneficiaryId,
      periodId: data.periodId,
      reason: data.reason,
      status: PromotionExceptionStatus.PENDING,
      requestedById: data.requestedById,
      requestedAt: data.requestedAt,
      reviewedById: null,
      reviewedAt: null,
      reviewComment: null,
      createdAt: now,
      updatedAt: now,
    };
    this.exceptions.set(created.id, created);
    return created;
  }

  async findExceptionById(id: string): Promise<PromotionExceptionItem | null> {
    const exc = this.exceptions.get(id);
    return exc ? this.enrichException(exc) : null;
  }

  async findExceptionForUpdate(
    iesId: string,
    id: string,
  ): Promise<PromotionException | null> {
    const exc = this.exceptions.get(id);
    return exc?.iesId === iesId ? exc : null;
  }

  async findExceptionByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
  ): Promise<PromotionException | null> {
    return (
      [...this.exceptions.values()].find(
        (item) =>
          item.iesId === iesId &&
          item.beneficiaryId === beneficiaryId &&
          item.periodId === periodId,
      ) ?? null
    );
  }

  async reviewExceptionInIes(
    iesId: string,
    id: string,
    data: ReviewPromotionExceptionData,
  ): Promise<PromotionException> {
    const existing = this.exceptions.get(id);
    if (existing?.iesId !== iesId) throw new Error(`Missing exception ${id}`);
    const updated: PromotionException = {
      ...existing,
      status: data.status,
      reviewedById: data.reviewedById,
      reviewedAt: data.reviewedAt,
      reviewComment: data.reviewComment,
      updatedAt: new Date(),
    };
    this.exceptions.set(id, updated);
    return updated;
  }

  async findExceptionsConsolidated(
    filter: PromotionExceptionFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<PromotionExceptionItem>> {
    const enriched = [...this.exceptions.values()]
      .map((item) => this.enrichException(item))
      .filter((item) => matchesExceptionFilter(item, filter))
      .sort(
        (a, b) =>
          b.exception.requestedAt.getTime() - a.exception.requestedAt.getTime(),
      );

    return pageSlice(enriched, page, limit);
  }

  async createPromotionInIes(
    iesId: string,
    data: CreatePromotionData,
  ): Promise<Promotion> {
    const dup = await this.findPromotionByBeneficiaryAndPeriod(
      iesId,
      data.beneficiaryId,
      data.periodId,
    );
    if (dup) {
      throw new DuplicatePromotionError(data.beneficiaryId, data.periodId);
    }
    const created: Promotion = {
      id: randomUUID(),
      iesId,
      beneficiaryId: data.beneficiaryId,
      periodId: data.periodId,
      trackingRecordId: data.trackingRecordId,
      previousSemester: data.previousSemester,
      newSemester: data.newSemester,
      result: data.result,
      evaluatedRules: data.evaluatedRules,
      notes: data.notes,
      registeredById: data.registeredById,
      approvedById: data.approvedById,
      createdAt: new Date(),
    };
    this.promotions.set(created.id, created);
    return created;
  }

  async findPromotionByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
  ): Promise<Promotion | null> {
    return (
      [...this.promotions.values()].find(
        (item) =>
          item.iesId === iesId &&
          item.beneficiaryId === beneficiaryId &&
          item.periodId === periodId,
      ) ?? null
    );
  }

  async findPromotionById(id: string): Promise<PromotionItem | null> {
    const promotion = this.promotions.get(id);
    return promotion ? this.enrichPromotion(promotion) : null;
  }

  async findPromotionsConsolidated(
    filter: PromotionFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<PromotionItem>> {
    const enriched = [...this.promotions.values()]
      .map((item) => this.enrichPromotion(item))
      .filter((item) => matchesPromotionFilter(item, filter))
      .sort((a, b) => a.beneficiaryName.localeCompare(b.beneficiaryName));

    return pageSlice(enriched, page, limit);
  }

  private listBeneficiaries(iesId: string): SeededBeneficiary[] {
    if (this.liveBeneficiaries) {
      return [...this.liveBeneficiaries.rows.values()].filter(
        (b) => b.iesId === iesId,
      );
    }
    return [...this.beneficiaries.values()].filter((b) => b.iesId === iesId);
  }

  private async findTrackingByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
  ): Promise<SeededTracking | null> {
    if (this.liveTracking) {
      const bundle = await this.liveTracking.findByBeneficiaryAndPeriod(
        iesId,
        beneficiaryId,
        periodId,
      );
      if (!bundle) return null;
      return {
        id: bundle.record.id,
        iesId: bundle.record.iesId,
        beneficiaryId: bundle.record.beneficiaryId,
        periodId: bundle.record.periodId,
        versionId: bundle.record.versionId,
        status: bundle.record.status,
        finalGrade: bundle.record.finalGrade,
        normalizedGrade: bundle.record.normalizedGrade,
        academicStatus: bundle.record.academicStatus,
        failedSubjects: bundle.record.failedSubjects,
        attendancePct: bundle.record.attendancePct,
        englishPassed: bundle.englishRecord?.passed ?? null,
      };
    }
    return (
      [...this.trackingRecords.values()].find(
        (r) =>
          r.iesId === iesId &&
          r.beneficiaryId === beneficiaryId &&
          r.periodId === periodId,
      ) ?? null
    );
  }

  private getBeneficiary(id: string): SeededBeneficiary | undefined {
    return this.liveBeneficiaries?.rows.get(id) ?? this.beneficiaries.get(id);
  }

  private async getTracking(
    id: string | null,
  ): Promise<SeededTracking | undefined> {
    if (!id) return undefined;
    if (this.liveTracking) {
      const bundle = await this.liveTracking.findById(id);
      if (bundle) {
        return {
          id: bundle.record.id,
          iesId: bundle.record.iesId,
          beneficiaryId: bundle.record.beneficiaryId,
          periodId: bundle.record.periodId,
          versionId: bundle.record.versionId,
          status: bundle.record.status,
          finalGrade: bundle.record.finalGrade,
          normalizedGrade: bundle.record.normalizedGrade,
          academicStatus: bundle.record.academicStatus,
          failedSubjects: bundle.record.failedSubjects,
          attendancePct: bundle.record.attendancePct,
          englishPassed: bundle.englishRecord?.passed ?? null,
        };
      }
    }
    return this.trackingRecords.get(id);
  }

  private async enrichEvaluation(
    evaluation: PromotionEvaluation,
  ): Promise<PromotionEvaluationItem> {
    const ies = this.iesTargets.get(evaluation.iesId);
    const beneficiary = this.getBeneficiary(evaluation.beneficiaryId);
    const program = beneficiary
      ? this.programs.get(beneficiary.programId)
      : undefined;
    const period = this.periods.get(evaluation.periodId);
    const tr = await this.getTracking(evaluation.trackingRecordId);
    const exc = [...this.exceptions.values()].find(
      (item) => item.evaluationId === evaluation.id,
    );
    const promo = [...this.promotions.values()].find(
      (item) =>
        item.beneficiaryId === evaluation.beneficiaryId &&
        item.periodId === evaluation.periodId,
    );

    return {
      evaluation,
      iesName: ies?.name ?? 'IES',
      beneficiaryName: beneficiary?.fullName ?? 'Beneficiary',
      documentNumber: beneficiary?.documentNumber ?? '0000',
      beneficiaryStatus: beneficiary?.status ?? BeneficiaryStatus.ACTIVE,
      programId: beneficiary?.programId ?? 'prog',
      programName: program?.name ?? 'Program',
      periodCode: period?.code ?? evaluation.periodId,
      trackingStatus: tr?.status ?? null,
      finalGrade: tr?.finalGrade ?? null,
      normalizedGrade: tr?.normalizedGrade ?? null,
      academicStatus: tr?.academicStatus ?? null,
      failedSubjects: tr?.failedSubjects ?? null,
      attendancePct: tr?.attendancePct ?? null,
      englishPassed: tr?.englishPassed ?? null,
      selfReportSubmitted: this.selfReports.has(
        `${evaluation.beneficiaryId}::${evaluation.periodId}`,
      ),
      willGraduateIfPromoted:
        evaluation.currentSemester >= evaluation.programDurationSemesters,
      adjustedByName: evaluation.adjustedById ? 'User' : null,
      exceptionRequest: exc
        ? {
            id: exc.id,
            status: exc.status,
            reason: exc.reason,
            requestedById: exc.requestedById,
            requestedAt: exc.requestedAt,
            reviewedById: exc.reviewedById,
            reviewedAt: exc.reviewedAt,
            reviewComment: exc.reviewComment,
          }
        : null,
      promotion: promo
        ? {
            id: promo.id,
            result: promo.result,
            previousSemester: promo.previousSemester,
            newSemester: promo.newSemester,
            notes: promo.notes,
            registeredById: promo.registeredById,
            approvedById: promo.approvedById,
            createdAt: promo.createdAt,
          }
        : null,
    };
  }

  private enrichException(exc: PromotionException): PromotionExceptionItem {
    const ies = this.iesTargets.get(exc.iesId);
    const beneficiary = this.getBeneficiary(exc.beneficiaryId);
    const program = beneficiary
      ? this.programs.get(beneficiary.programId)
      : undefined;
    const period = this.periods.get(exc.periodId);
    const evalItem = this.evaluations.get(exc.evaluationId);

    return {
      exception: exc,
      iesName: ies?.name ?? 'IES',
      beneficiaryName: beneficiary?.fullName ?? 'Beneficiary',
      documentNumber: beneficiary?.documentNumber ?? '0000',
      programId: beneficiary?.programId ?? 'prog',
      programName: program?.name ?? 'Program',
      periodCode: period?.code ?? exc.periodId,
      currentSemester: evalItem?.currentSemester ?? 1,
      programDurationSemesters: evalItem?.programDurationSemesters ?? 10,
      computedClassification:
        evalItem?.computedClassification ??
        PromotionClassification.NOT_ELIGIBLE,
      effectiveClassification:
        evalItem?.effectiveClassification ??
        PromotionClassification.NOT_ELIGIBLE,
      requestedByName: 'Requester',
      reviewedByName: exc.reviewedById ? 'Reviewer' : null,
    };
  }

  private enrichPromotion(promotion: Promotion): PromotionItem {
    const ies = this.iesTargets.get(promotion.iesId);
    const beneficiary = this.getBeneficiary(promotion.beneficiaryId);
    const program = beneficiary
      ? this.programs.get(beneficiary.programId)
      : undefined;
    const period = this.periods.get(promotion.periodId);
    const status = beneficiary?.status ?? BeneficiaryStatus.ACTIVE;

    return {
      promotion,
      iesName: ies?.name ?? 'IES',
      beneficiaryName: beneficiary?.fullName ?? 'Beneficiary',
      documentNumber: beneficiary?.documentNumber ?? '0000',
      beneficiaryStatus: status,
      programId: beneficiary?.programId ?? 'prog',
      programName: program?.name ?? 'Program',
      periodCode: period?.code ?? promotion.periodId,
      registeredByName: 'Operator',
      approvedByName: promotion.approvedById ? 'Admin' : null,
      graduated:
        status === BeneficiaryStatus.GRADUATED &&
        (promotion.result === PromotionResult.PROMOTED ||
          promotion.result === PromotionResult.EXCEPTION_APPROVED) &&
        promotion.newSemester === promotion.previousSemester,
    };
  }
}

function pageSlice<T>(items: T[], page: number, limit: number): PageRows<T> {
  const start = (page - 1) * limit;
  return {
    data: items.slice(start, start + limit),
    total: items.length,
  };
}

function matchesEvaluationFilter(
  item: PromotionEvaluationItem,
  filter: PromotionEvaluationFilter,
): boolean {
  if (filter.iesId && item.evaluation.iesId !== filter.iesId) return false;
  if (filter.periodId && item.evaluation.periodId !== filter.periodId) {
    return false;
  }
  if (filter.programId && item.programId !== filter.programId) return false;
  if (
    filter.beneficiaryId &&
    item.evaluation.beneficiaryId !== filter.beneficiaryId
  ) {
    return false;
  }
  if (
    filter.classification &&
    item.evaluation.effectiveClassification !== filter.classification
  ) {
    return false;
  }
  if (
    filter.exceptionStatus &&
    item.exceptionRequest?.status !== filter.exceptionStatus
  ) {
    return false;
  }
  if (filter.pendingExecutionOnly && item.promotion !== null) return false;
  if (filter.search) {
    const term = filter.search.toLowerCase();
    return (
      item.beneficiaryName.toLowerCase().includes(term) ||
      item.documentNumber.toLowerCase().includes(term)
    );
  }
  return true;
}

function matchesExceptionFilter(
  item: PromotionExceptionItem,
  filter: PromotionExceptionFilter,
): boolean {
  if (filter.iesId && item.exception.iesId !== filter.iesId) return false;
  if (filter.periodId && item.exception.periodId !== filter.periodId) {
    return false;
  }
  if (
    filter.beneficiaryId &&
    item.exception.beneficiaryId !== filter.beneficiaryId
  ) {
    return false;
  }
  if (filter.status && item.exception.status !== filter.status) return false;
  if (filter.search) {
    const term = filter.search.toLowerCase();
    return (
      item.beneficiaryName.toLowerCase().includes(term) ||
      item.documentNumber.toLowerCase().includes(term)
    );
  }
  return true;
}

function matchesPromotionFilter(
  item: PromotionItem,
  filter: PromotionFilter,
): boolean {
  if (filter.iesId && item.promotion.iesId !== filter.iesId) return false;
  if (filter.periodId && item.promotion.periodId !== filter.periodId) {
    return false;
  }
  if (filter.programId && item.programId !== filter.programId) return false;
  if (
    filter.beneficiaryId &&
    item.promotion.beneficiaryId !== filter.beneficiaryId
  ) {
    return false;
  }
  if (filter.result && item.promotion.result !== filter.result) return false;
  if (filter.search) {
    const term = filter.search.toLowerCase();
    return (
      item.beneficiaryName.toLowerCase().includes(term) ||
      item.documentNumber.toLowerCase().includes(term)
    );
  }
  return true;
}
