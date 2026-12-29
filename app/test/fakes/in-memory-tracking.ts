import { randomUUID } from 'node:crypto';
import type { PageRows } from '../../src/common/dto/page.js';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import {
  BeneficiaryStatus,
  CutoffGradeStatus,
  TrackingRecordStatus,
} from '../../src/common/enums/index.js';
import { AuditAction } from '../../src/generated/prisma/enums.js';
import type {
  ConsolidatedTrackingItem,
  CutoffGrade,
  CutoffGradeHistoryEntry,
  CutoffGradeHistorySnapshot,
  EnglishRecord,
  TrackingRecord,
} from '../../src/modules/academic-tracking/academic-tracking.types.js';
import type {
  CorrectCutoffGradeParams,
  CutoffGradeDao,
  UpsertCutoffGradeParams,
} from '../../src/modules/academic-tracking/dao/cutoff-grade.dao.js';
import {
  EffectiveGradingModelDao,
  pickEffectiveVersionId,
  type ActiveModelAssignment,
} from '../../src/modules/academic-tracking/dao/effective-grading-model.dao.js';
import type {
  TrackingConsolidatedDao,
  TrackingConsolidatedFilter,
} from '../../src/modules/academic-tracking/dao/tracking-consolidated.dao.js';
import type {
  GenerationTarget,
  StudentWithoutRecord,
  TrackingGenerationDao,
} from '../../src/modules/academic-tracking/dao/tracking-generation.dao.js';
import {
  DuplicateTrackingRecordError,
  TrackingRecordDao,
  type BeneficiaryTarget,
  type ComputedTrackingUpdate,
  type IesSchemaTarget,
  type MetricsUpdate,
  type NewTrackingRecord,
  type StatusUpdate,
  type TrackingRecordBundle,
} from '../../src/modules/academic-tracking/dao/tracking-record.dao.js';

interface StoredEffectiveAssignment {
  iesId: string;
  programId: string | null;
  versionId: string;
  fromPeriodId: string;
  toPeriodId: string | null;
}

/** In-memory grading-model resolver for unit and E2E tests. */
export class InMemoryEffectiveGradingModelDao extends EffectiveGradingModelDao {
  private readonly assignments: StoredEffectiveAssignment[] = [];
  private readonly periodStartDates = new Map<string, Date>();

  registerPeriod(periodId: string, startDate: Date): void {
    this.periodStartDates.set(periodId, startDate);
  }

  assign(assignment: StoredEffectiveAssignment): void {
    this.assignments.push(assignment);
  }

  async findEffectiveVersionId(params: {
    iesId: string;
    programId: string;
    periodId: string;
  }): Promise<string | null> {
    const active = await this.findEffectiveAssignmentsForIes({
      iesId: params.iesId,
      periodId: params.periodId,
    });
    return pickEffectiveVersionId(active, params.programId);
  }

  async findEffectiveAssignmentsForIes(params: {
    iesId: string;
    periodId: string;
  }): Promise<ActiveModelAssignment[]> {
    const targetStart = this.periodStartDates.get(params.periodId);
    const matching = this.assignments
      .filter((item) => {
        if (item.iesId !== params.iesId) return false;
        if (!targetStart) return item.fromPeriodId === params.periodId;
        const fromStart = this.periodStartDates.get(item.fromPeriodId);
        const toStart = item.toPeriodId
          ? this.periodStartDates.get(item.toPeriodId)
          : undefined;
        if (!fromStart) return item.fromPeriodId === params.periodId;
        return fromStart <= targetStart && (!toStart || targetStart < toStart);
      })
      .sort((a, b) => {
        const aTime = this.periodStartDates.get(a.fromPeriodId)?.getTime() ?? 0;
        const bTime = this.periodStartDates.get(b.fromPeriodId)?.getTime() ?? 0;
        return bTime - aTime;
      });

    const byProgram = new Map<string | null, string>();
    for (const item of matching) {
      if (!byProgram.has(item.programId)) {
        byProgram.set(item.programId, item.versionId);
      }
    }
    return [...byProgram.entries()].map(([programId, versionId]) => ({
      programId,
      versionId,
    }));
  }
}

interface BeneficiaryMetadata extends BeneficiaryTarget {
  fullName: string;
  documentNumber: string;
  programName: string;
}

/** In-memory tracking store mirroring multi-tenant constraints for unit/E2E tests. */
export class InMemoryTrackingRecordDao
  extends TrackingRecordDao
  implements CutoffGradeDao, TrackingConsolidatedDao, TrackingGenerationDao
{
  private readonly beneficiaries = new Map<string, BeneficiaryMetadata>();
  private readonly iesList: IesSchemaTarget[] = [];
  private readonly periodCodes = new Map<string, string>();
  private readonly versionComponents = new Map<
    string,
    ConsolidatedTrackingItem['components']
  >();
  private readonly records = new Map<string, TrackingRecord>();
  private readonly cutoffs = new Map<string, CutoffGrade>();
  private readonly englishByRecord = new Map<string, EnglishRecord>();
  private readonly cutoffHistory = new Map<string, CutoffGradeHistoryEntry[]>();

  seedIes(target: IesSchemaTarget): void {
    this.iesList.push(target);
  }

  seedBeneficiary(beneficiary: BeneficiaryMetadata): void {
    this.beneficiaries.set(beneficiary.id, beneficiary);
  }

  seedPeriodCode(periodId: string, code: string): void {
    this.periodCodes.set(periodId, code);
  }

  seedVersionComponents(
    versionId: string,
    components: ConsolidatedTrackingItem['components'],
  ): void {
    this.versionComponents.set(versionId, components);
  }

  async findBeneficiaryTarget(
    beneficiaryId: string,
  ): Promise<BeneficiaryTarget | null> {
    const found = this.beneficiaries.get(beneficiaryId);
    if (!found) return null;
    return {
      id: found.id,
      iesId: found.iesId,
      programId: found.programId,
      currentSemester: found.currentSemester,
      status: found.status,
    };
  }

  async findById(id: string): Promise<TrackingRecordBundle | null> {
    const record = this.records.get(id);
    return record ? this.toBundle(record) : null;
  }

  async findByIdInIesForUpdate(
    iesId: string,
    id: string,
  ): Promise<TrackingRecordBundle | null> {
    const record = this.records.get(id);
    if (record?.iesId !== iesId) return null;
    return this.toBundle(record);
  }

  async findByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
  ): Promise<TrackingRecordBundle | null> {
    for (const record of this.records.values()) {
      if (
        record.iesId === iesId &&
        record.beneficiaryId === beneficiaryId &&
        record.periodId === periodId
      ) {
        return this.toBundle(record);
      }
    }
    return null;
  }

  async create(data: NewTrackingRecord): Promise<TrackingRecordBundle> {
    const existing = await this.findByBeneficiaryAndPeriod(
      data.iesId,
      data.beneficiaryId,
      data.periodId,
    );
    if (existing) {
      throw new DuplicateTrackingRecordError(data.beneficiaryId, data.periodId);
    }

    const now = new Date();
    const record: TrackingRecord = {
      id: randomUUID(),
      iesId: data.iesId,
      beneficiaryId: data.beneficiaryId,
      periodId: data.periodId,
      programId: data.programId,
      semester: data.semester,
      versionId: data.versionId,
      estimatedGrade: null,
      finalGrade: null,
      normalizedGrade: null,
      academicStatus: null,
      attendancePct: null,
      failedSubjects: null,
      merits: null,
      observations: null,
      recommendations: null,
      returnComment: null,
      status: TrackingRecordStatus.OPEN,
      closedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(record.id, record);
    return this.toBundle(record);
  }

  async updateSemester(
    _iesId: string,
    id: string,
    semester: number,
  ): Promise<TrackingRecordBundle> {
    const record = this.records.get(id);
    if (!record) throw new Error(`Record "${id}" missing.`);
    const updated: TrackingRecord = { ...record, semester };
    this.records.set(id, updated);
    return this.toBundle(updated);
  }

  async createManyForPeriod(
    iesId: string,
    records: NewTrackingRecord[],
  ): Promise<TrackingRecord[]> {
    const created: TrackingRecord[] = [];
    for (const item of records) {
      const exists = await this.findByBeneficiaryAndPeriod(
        iesId,
        item.beneficiaryId,
        item.periodId,
      );
      if (exists) continue;
      const bundle = await this.create(item);
      created.push(bundle.record);
    }
    return created;
  }

  async findTargets(): Promise<GenerationTarget[]> {
    return [];
  }

  async holdOpenPeriod(): Promise<boolean> {
    return true;
  }

  async findStudentsWithoutRecord(
    { iesId, periodId }: GenerationTarget,
    { afterId, take }: { afterId?: string; take: number },
  ): Promise<StudentWithoutRecord[]> {
    const withRecord = new Set(
      [...this.records.values()]
        .filter((record) => record.periodId === periodId)
        .map((record) => record.beneficiaryId),
    );
    return [...this.beneficiaries.values()]
      .filter(
        (item) =>
          item.iesId === iesId &&
          item.status === BeneficiaryStatus.ACTIVE &&
          !withRecord.has(item.id) &&
          (!afterId || item.id > afterId),
      )
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .slice(0, take);
  }

  async findAllIesWithSchemas(): Promise<IesSchemaTarget[]> {
    return [...this.iesList];
  }

  async upsertCutoffGrade(
    params: UpsertCutoffGradeParams,
  ): Promise<CutoffGrade> {
    const now = new Date();
    const existing = [...this.cutoffs.values()].find(
      (item) =>
        item.trackingRecordId === params.trackingRecordId &&
        item.componentId === params.componentId,
    );

    const saved: CutoffGrade = {
      id: existing?.id ?? randomUUID(),
      trackingRecordId: params.trackingRecordId,
      componentId: params.componentId,
      grade: params.grade,
      cumulativeGrade: params.cumulativeGrade,
      progressPct: params.progressPct,
      gradedOn: params.gradedOn,
      notGraded: params.notGraded,
      notGradedReason: params.notGradedReason,
      notes: params.notes,
      status: params.status,
      correctionReason: existing?.correctionReason ?? null,
      registeredById: params.registeredById,
      submittedAt: params.submittedAt,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.cutoffs.set(saved.id, saved);
    this.appendHistory(saved.id, {
      id: randomUUID(),
      action: existing ? AuditAction.UPDATE : AuditAction.CREATE,
      changedById: params.registeredById ?? 'system',
      changedByName: null,
      changedAt: now,
      reason: null,
      previousValue: existing ? toHistorySnapshot(existing) : null,
      newValue: toHistorySnapshot(saved),
    });
    return structuredClone(saved);
  }

  async correctCutoffGrade(
    params: CorrectCutoffGradeParams,
  ): Promise<CutoffGrade> {
    const existing = this.cutoffs.get(params.cutoffGradeId);
    if (!existing) {
      throw new Error(`CutoffGrade "${params.cutoffGradeId}" missing.`);
    }
    const now = new Date();
    const updated: CutoffGrade = {
      ...existing,
      grade: params.grade,
      cumulativeGrade: params.cumulativeGrade,
      progressPct: params.progressPct,
      gradedOn: params.gradedOn,
      notGraded: params.notGraded,
      notGradedReason: params.notGradedReason,
      notes: params.notes,
      status: CutoffGradeStatus.SUBMITTED,
      correctionReason: params.correctionReason,
      registeredById: params.registeredById,
      submittedAt: params.submittedAt,
      updatedAt: now,
    };
    this.cutoffs.set(updated.id, updated);
    this.appendHistory(updated.id, {
      id: randomUUID(),
      action: AuditAction.UPDATE,
      changedById: params.registeredById,
      changedByName: null,
      changedAt: now,
      reason: params.correctionReason,
      previousValue: toHistorySnapshot(existing),
      newValue: toHistorySnapshot(updated),
    });
    return structuredClone(updated);
  }

  async findCutoffHistory(
    cutoffId: string,
  ): Promise<CutoffGradeHistoryEntry[]> {
    return structuredClone(this.cutoffHistory.get(cutoffId) ?? []);
  }

  async updateComputedFields(
    _iesId: string,
    id: string,
    data: ComputedTrackingUpdate,
  ): Promise<TrackingRecord> {
    const record = this.records.get(id);
    if (!record) throw new Error(`Record "${id}" missing.`);
    const updated: TrackingRecord = {
      ...record,
      estimatedGrade: data.estimatedGrade,
      finalGrade: data.finalGrade,
      normalizedGrade: data.normalizedGrade,
      academicStatus: data.academicStatus,
      ...(data.observations !== undefined && {
        observations: data.observations,
      }),
      updatedAt: new Date(),
    };
    this.records.set(id, updated);
    return structuredClone(updated);
  }

  async updateMetrics(
    _iesId: string,
    id: string,
    data: MetricsUpdate,
  ): Promise<TrackingRecordBundle> {
    const record = this.records.get(id);
    if (!record) throw new Error(`Record "${id}" missing.`);
    const updated: TrackingRecord = {
      ...record,
      ...(data.attendancePct !== undefined && {
        attendancePct: data.attendancePct,
      }),
      ...(data.failedSubjects !== undefined && {
        failedSubjects: data.failedSubjects,
      }),
      ...(data.merits !== undefined && { merits: data.merits }),
      ...(data.observations !== undefined && {
        observations: data.observations,
      }),
      ...(data.recommendations !== undefined && {
        recommendations: data.recommendations,
      }),
      academicStatus: data.academicStatus,
      updatedAt: new Date(),
    };
    this.records.set(id, updated);

    if (data.englishRecord !== undefined) {
      const now = new Date();
      const existing = this.englishByRecord.get(id);
      this.englishByRecord.set(id, {
        id: existing?.id ?? randomUUID(),
        trackingRecordId: id,
        applies: data.englishRecord.applies,
        grade: data.englishRecord.grade,
        passed: data.englishRecord.passed,
        languageLevel: data.englishRecord.languageLevel,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      });
    }

    return this.toBundle(updated);
  }

  async updateStatus(
    _iesId: string,
    id: string,
    data: StatusUpdate,
  ): Promise<TrackingRecord> {
    const record = this.records.get(id);
    if (!record) throw new Error(`Record "${id}" missing.`);
    const updated: TrackingRecord = {
      ...record,
      status: data.status,
      ...(data.returnComment !== undefined && {
        returnComment: data.returnComment,
      }),
      ...(data.closedAt !== undefined && { closedAt: data.closedAt }),
      updatedAt: new Date(),
    };
    this.records.set(id, updated);
    return structuredClone(updated);
  }

  async findConsolidated(
    filter: TrackingConsolidatedFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<ConsolidatedTrackingItem>> {
    const text = filter.search?.toLowerCase();
    const matches = [...this.records.values()]
      .filter((record) => {
        if (filter.iesId && record.iesId !== filter.iesId) return false;
        if (filter.periodId && record.periodId !== filter.periodId)
          return false;
        if (filter.programId && record.programId !== filter.programId) {
          return false;
        }
        if (
          filter.beneficiaryId &&
          record.beneficiaryId !== filter.beneficiaryId
        ) {
          return false;
        }
        if (filter.status && record.status !== filter.status) return false;
        if (
          filter.academicStatus &&
          (record.academicStatus ?? 'IN_PROGRESS') !== filter.academicStatus
        ) {
          return false;
        }
        if (text) {
          const ben = this.beneficiaries.get(record.beneficiaryId);
          const haystack =
            `${ben?.fullName ?? ''} ${ben?.documentNumber ?? ''}`.toLowerCase();
          if (!haystack.includes(text)) return false;
        }
        return true;
      })
      .map((record) => {
        const ben = this.beneficiaries.get(record.beneficiaryId);
        const components = this.versionComponents.get(record.versionId) ?? [];
        const bundle = this.toBundle(record);
        return {
          record: bundle.record,
          beneficiaryName: ben?.fullName ?? 'Unknown',
          documentNumber: ben?.documentNumber ?? '',
          periodCode: this.periodCodes.get(record.periodId) ?? record.periodId,
          programName: ben?.programName ?? 'Unknown Program',
          components,
          cutoffGrades: bundle.cutoffGrades,
          englishRecord: bundle.englishRecord,
        };
      });

    const start = (page - 1) * limit;
    return {
      data: matches.slice(start, start + limit),
      total: matches.length,
    };
  }

  private appendHistory(
    cutoffId: string,
    entry: CutoffGradeHistoryEntry,
  ): void {
    const entries = this.cutoffHistory.get(cutoffId) ?? [];
    entries.push(entry);
    this.cutoffHistory.set(cutoffId, entries);
  }

  private toBundle(record: TrackingRecord): TrackingRecordBundle {
    const cutoffGrades = [...this.cutoffs.values()].filter(
      (item) => item.trackingRecordId === record.id,
    );
    return {
      record: structuredClone(record),
      cutoffGrades: structuredClone(cutoffGrades),
      englishRecord: structuredClone(
        this.englishByRecord.get(record.id) ?? null,
      ),
    };
  }
}

function toHistorySnapshot(cutoff: CutoffGrade): CutoffGradeHistorySnapshot {
  return {
    grade: cutoff.grade,
    cumulativeGrade: cutoff.cumulativeGrade,
    progressPct: cutoff.progressPct,
    gradedOn: cutoff.gradedOn,
    notGraded: cutoff.notGraded,
    notGradedReason: cutoff.notGradedReason,
    notes: cutoff.notes,
    status: cutoff.status,
    correctionReason: cutoff.correctionReason,
  };
}
