import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { z } from 'zod';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  BeneficiaryStatus,
  CutoffGradeStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { conflictOnDatabaseRule } from '../../../database/database-rule-conflict.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  Prisma as TenantPrisma,
  type AcademicStatus as TenantAcademicStatus,
  type CutoffGradeStatus as TenantCutoffStatus,
  type TrackingRecordStatus as TenantRecordStatus,
} from '../../../generated/prisma-tenant/client.js';
import {
  ACADEMIC_STATUS_IN_PROGRESS,
  CUTOFF_GRADE_AUDIT_ENTITY,
  type ConsolidatedTrackingItem,
  type CutoffGrade,
  type CutoffGradeHistoryEntry,
  type CutoffGradeHistorySnapshot,
  type TrackingRecord,
} from '../academic-tracking.types.js';
import { calendarDateToUtcDate } from './calendar-date.js';
import {
  DuplicateTrackingRecordError,
  TrackingRecordDao,
  type BeneficiaryTarget,
  type ComputedTrackingUpdate,
  type CorrectCutoffGradeParams,
  type IesSchemaTarget,
  type MetricsUpdate,
  type NewTrackingRecord,
  type StatusUpdate,
  type TrackingConsolidatedFilter,
  type TrackingRecordBundle,
  type UpsertCutoffGradeParams,
} from './tracking-record.dao.js';
import {
  decimalToNumber,
  fromViewCutoffRow,
  fromViewEnglishRow,
  fromViewRecordRow,
  toBeneficiaryStatus,
  toBundle,
  toCutoffGrade,
  toTrackingRecord,
  type ConsolidatedCutoffRow,
  type ConsolidatedEnglishRow,
  type ConsolidatedViewRow,
  type TenantClient,
} from './tracking-row.js';

interface ComponentMetaRow {
  id: string;
  versionId: string;
  position: number;
  name: string;
  weightPct: { toNumber(): number } | null;
  required: boolean;
}

const cutoffHistorySnapshotSchema = z.object({
  grade: z.number().nullable().default(null),
  cumulativeGrade: z.number().nullable().default(null),
  progressPct: z.number().nullable().default(null),
  gradedOn: z.string().nullable().default(null),
  notGraded: z.boolean().default(false),
  notGradedReason: z.string().nullable().default(null),
  notes: z.string().nullable().default(null),
  status: z.enum(CutoffGradeStatus),
  correctionReason: z.string().nullable().default(null),
});

/**
 * Persists student tracking records in each IES schema (`TenantPrismaService`)
 * and queries consolidated views in `public` (`v_tracking_records`, etc.).
 */
@Injectable()
export class PrismaTrackingRecordDao extends TrackingRecordDao {
  private readonly logger = new Logger(PrismaTrackingRecordDao.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async findBeneficiaryTarget(
    beneficiaryId: string,
  ): Promise<BeneficiaryTarget | null> {
    const iesId = await this.tenants.findIesIdOfBeneficiary(beneficiaryId);
    if (!iesId) return null;

    const client = await this.tenants.forIes(iesId);
    const row = await client.beneficiary.findUnique({
      where: { id: beneficiaryId },
      select: {
        id: true,
        programId: true,
        currentSemester: true,
        status: true,
      },
    });
    if (!row) return null;

    return {
      id: row.id,
      iesId,
      programId: row.programId,
      currentSemester: row.currentSemester,
      status: toBeneficiaryStatus(row.status),
    };
  }

  async findById(id: string): Promise<TrackingRecordBundle | null> {
    const iesId = await this.findIesIdOfRecord(id);
    if (!iesId) return null;

    const client = await this.tenants.forIes(iesId);
    const row = await client.trackingRecord.findUnique({
      where: { id },
      include: { cutoffGrades: true, englishRecord: true },
    });
    return row ? toBundle(iesId, row) : null;
  }

  async findByIdInIesForUpdate(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<TrackingRecordBundle | null> {
    const client = tx as TenantClient;
    const schema = await this.tenants.schemaOf(iesId);
    // Schema name is validated by TenantPrismaService; raw SQL locks the row.
    await client.$queryRaw(
      TenantPrisma.sql`SELECT 1 FROM ${TenantPrisma.raw(`"${schema}"`)}."tracking_records" WHERE "id" = ${id} FOR UPDATE`,
    );
    const row = await client.trackingRecord.findUnique({
      where: { id },
      include: { cutoffGrades: true, englishRecord: true },
    });
    return row ? toBundle(iesId, row) : null;
  }

  async findByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<TrackingRecordBundle | null> {
    return this.onTenant(iesId, tx, async (client) => {
      const row = await client.trackingRecord.findUnique({
        where: { beneficiaryId_periodId: { beneficiaryId, periodId } },
        include: { cutoffGrades: true, englishRecord: true },
      });
      return row ? toBundle(iesId, row) : null;
    });
  }

  async create(
    data: NewTrackingRecord,
    tx?: Transaction,
  ): Promise<TrackingRecordBundle> {
    return this.onTenant(data.iesId, tx, async (client) => {
      try {
        const created = await conflictOnDatabaseRule(
          client.trackingRecord.create({
            data: {
              beneficiaryId: data.beneficiaryId,
              periodId: data.periodId,
              programId: data.programId,
              semester: data.semester,
              versionId: data.versionId,
            },
            include: { cutoffGrades: true, englishRecord: true },
          }),
        );
        return toBundle(data.iesId, created);
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new DuplicateTrackingRecordError(
            data.beneficiaryId,
            data.periodId,
          );
        }
        throw error;
      }
    });
  }

  async updateSemester(
    iesId: string,
    id: string,
    semester: number,
    tx?: Transaction,
  ): Promise<TrackingRecordBundle> {
    return this.onTenant(iesId, tx, async (client) => {
      const row = await conflictOnDatabaseRule(
        client.trackingRecord.update({
          where: { id },
          data: { semester },
          include: { cutoffGrades: true, englishRecord: true },
        }),
      );
      return toBundle(iesId, row);
    });
  }

  async createManyForPeriod(
    iesId: string,
    records: NewTrackingRecord[],
    tx?: Transaction,
  ): Promise<TrackingRecord[]> {
    if (records.length === 0) return [];
    return this.onTenant(iesId, tx, async (client) => {
      const rows = await conflictOnDatabaseRule(
        client.trackingRecord.createManyAndReturn({
          data: records.map((item) => ({
            beneficiaryId: item.beneficiaryId,
            periodId: item.periodId,
            programId: item.programId,
            semester: item.semester,
            versionId: item.versionId,
          })),
          skipDuplicates: true,
        }),
      );
      return rows.map((row) => toTrackingRecord(iesId, row));
    });
  }

  async findActiveBeneficiariesByIes(
    iesId: string,
  ): Promise<BeneficiaryTarget[]> {
    const client = await this.tenants.forIes(iesId);
    const rows = await client.beneficiary.findMany({
      where: { status: BeneficiaryStatus.ACTIVE },
      select: {
        id: true,
        programId: true,
        currentSemester: true,
        status: true,
      },
    });
    return rows.map((row) => ({
      id: row.id,
      iesId,
      programId: row.programId,
      currentSemester: row.currentSemester,
      status: toBeneficiaryStatus(row.status),
    }));
  }

  async findAllIesWithSchemas(): Promise<IesSchemaTarget[]> {
    const rows = await this.prisma.ies.findMany({
      where: { schemaName: { not: null } },
      select: { id: true, schemaName: true },
    });
    return rows.filter(
      (row): row is IesSchemaTarget => row.schemaName !== null,
    );
  }

  async upsertCutoffGrade(
    params: UpsertCutoffGradeParams,
    tx: Transaction,
  ): Promise<CutoffGrade> {
    const gradedOn = params.gradedOn
      ? calendarDateToUtcDate(params.gradedOn)
      : null;
    const row = await conflictOnDatabaseRule(
      (tx as TenantClient).cutoffGrade.upsert({
        where: {
          trackingRecordId_componentId: {
            trackingRecordId: params.trackingRecordId,
            componentId: params.componentId,
          },
        },
        create: {
          trackingRecordId: params.trackingRecordId,
          componentId: params.componentId,
          grade: params.grade,
          cumulativeGrade: params.cumulativeGrade,
          progressPct: params.progressPct,
          gradedOn,
          notGraded: params.notGraded,
          notGradedReason: params.notGradedReason,
          notes: params.notes,
          status: params.status as TenantCutoffStatus,
          registeredById: params.registeredById,
          submittedAt: params.submittedAt,
        },
        update: {
          grade: params.grade,
          cumulativeGrade: params.cumulativeGrade,
          progressPct: params.progressPct,
          gradedOn,
          notGraded: params.notGraded,
          notGradedReason: params.notGradedReason,
          notes: params.notes,
          status: params.status as TenantCutoffStatus,
          registeredById: params.registeredById,
          submittedAt: params.submittedAt,
        },
      }),
    );
    return toCutoffGrade(row);
  }

  async correctCutoffGrade(
    params: CorrectCutoffGradeParams,
    tx: Transaction,
  ): Promise<CutoffGrade> {
    const client = tx as TenantClient;
    // PostgreSQL trigger requires reopening SUBMITTED -> DRAFT with a new
    // correction_reason before updating values and re-submitting.
    await conflictOnDatabaseRule(
      client.cutoffGrade.update({
        where: { id: params.cutoffGradeId },
        data: {
          status: CutoffGradeStatus.DRAFT as TenantCutoffStatus,
          correctionReason: params.correctionReason,
        },
      }),
    );
    const updated = await conflictOnDatabaseRule(
      client.cutoffGrade.update({
        where: { id: params.cutoffGradeId },
        data: {
          grade: params.grade,
          cumulativeGrade: params.cumulativeGrade,
          progressPct: params.progressPct,
          gradedOn: params.gradedOn
            ? calendarDateToUtcDate(params.gradedOn)
            : null,
          notGraded: params.notGraded,
          notGradedReason: params.notGradedReason,
          notes: params.notes,
          status: CutoffGradeStatus.SUBMITTED as TenantCutoffStatus,
          registeredById: params.registeredById,
          submittedAt: params.submittedAt,
        },
      }),
    );
    return toCutoffGrade(updated);
  }

  async updateComputedFields(
    iesId: string,
    id: string,
    data: ComputedTrackingUpdate,
    tx: Transaction,
  ): Promise<TrackingRecord> {
    const updated = await conflictOnDatabaseRule(
      (tx as TenantClient).trackingRecord.update({
        where: { id },
        data: {
          estimatedGrade: data.estimatedGrade,
          finalGrade: data.finalGrade,
          normalizedGrade: data.normalizedGrade,
          academicStatus: data.academicStatus as TenantAcademicStatus | null,
          ...(data.observations !== undefined && {
            observations: data.observations,
          }),
        },
      }),
    );
    return toTrackingRecord(iesId, updated);
  }

  async updateMetrics(
    iesId: string,
    id: string,
    data: MetricsUpdate,
    tx: Transaction,
  ): Promise<TrackingRecordBundle> {
    const client = tx as TenantClient;
    await conflictOnDatabaseRule(
      client.trackingRecord.update({
        where: { id },
        data: {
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
          academicStatus: data.academicStatus as TenantAcademicStatus | null,
        },
      }),
    );

    if (data.englishRecord !== undefined) {
      await conflictOnDatabaseRule(
        client.englishRecord.upsert({
          where: { trackingRecordId: id },
          create: {
            trackingRecordId: id,
            applies: data.englishRecord.applies,
            grade: data.englishRecord.grade,
            passed: data.englishRecord.passed,
            languageLevel: data.englishRecord.languageLevel,
          },
          update: {
            applies: data.englishRecord.applies,
            grade: data.englishRecord.grade,
            passed: data.englishRecord.passed,
            languageLevel: data.englishRecord.languageLevel,
          },
        }),
      );
    }

    const refreshed = await client.trackingRecord.findUniqueOrThrow({
      where: { id },
      include: { cutoffGrades: true, englishRecord: true },
    });
    return toBundle(iesId, refreshed);
  }

  async updateStatus(
    iesId: string,
    id: string,
    data: StatusUpdate,
    tx: Transaction,
  ): Promise<TrackingRecord> {
    const updated = await conflictOnDatabaseRule(
      (tx as TenantClient).trackingRecord.update({
        where: { id },
        data: {
          status: data.status as TenantRecordStatus,
          ...(data.returnComment !== undefined && {
            returnComment: data.returnComment,
          }),
          ...(data.closedAt !== undefined && { closedAt: data.closedAt }),
        },
      }),
    );
    return toTrackingRecord(iesId, updated);
  }

  async findConsolidated(
    filter: TrackingConsolidatedFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<ConsolidatedTrackingItem>> {
    await this.assertConsolidatedViewsExist();

    const from = Prisma.sql`
      FROM public.v_tracking_records tr
      JOIN public.v_beneficiaries b ON b.id = tr.beneficiary_id
      JOIN public.academic_periods ap ON ap.id = tr.period_id
      JOIN public.programs p ON p.id = tr.program_id
    `;
    const where = buildConsolidatedWhere(filter);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ConsolidatedViewRow[]>(Prisma.sql`
        SELECT tr.*,
               b.full_name AS beneficiary_name,
               b.document_number,
               ap.code AS period_code,
               p.name AS program_name
          ${from}
          ${where}
         ORDER BY ap.start_date DESC, b.full_name ASC, tr.id ASC
         LIMIT ${limit} OFFSET ${(page - 1) * limit}`),
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count
          ${from}
          ${where}`),
    ]);

    if (rows.length === 0) {
      return { data: [], total: Number(totals[0]?.count ?? 0) };
    }

    const data = await this.enrichConsolidatedRows(rows);
    return { data, total: Number(totals[0]?.count ?? 0) };
  }

  async findCutoffHistory(
    cutoffId: string,
  ): Promise<CutoffGradeHistoryEntry[]> {
    const rows = await this.prisma.auditLog.findMany({
      where: { entity: CUTOFF_GRADE_AUDIT_ENTITY, entityId: cutoffId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (rows.length === 0) return [];

    const userIds = [...new Set(rows.map((row) => row.userId))];
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true },
    });
    const namesById = new Map(users.map((user) => [user.id, user.name]));

    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      changedById: row.userId,
      changedByName: namesById.get(row.userId) ?? null,
      changedAt: row.createdAt,
      reason: row.reason,
      previousValue: parseCutoffSnapshot(row.oldValue),
      newValue: parseCutoffSnapshot(row.newValue),
    }));
  }

  private async enrichConsolidatedRows(
    rows: ConsolidatedViewRow[],
  ): Promise<ConsolidatedTrackingItem[]> {
    const recordIds = rows.map((row) => row.id);
    const versionIds = [...new Set(rows.map((row) => row.version_id))];

    const [cutoffRows, englishRows, componentRows] = await Promise.all([
      this.prisma.$queryRaw<ConsolidatedCutoffRow[]>(Prisma.sql`
        SELECT * FROM public.v_cutoff_grades
         WHERE tracking_record_id IN (${Prisma.join(recordIds)})`),
      this.prisma.$queryRaw<ConsolidatedEnglishRow[]>(Prisma.sql`
        SELECT * FROM public.v_english_records
         WHERE tracking_record_id IN (${Prisma.join(recordIds)})`),
      this.prisma.gradingModelComponent.findMany({
        where: { versionId: { in: versionIds } },
        orderBy: [{ position: 'asc' }],
      }),
    ]);

    const cutoffsByRecord = groupBy(
      cutoffRows.map(fromViewCutoffRow),
      (item) => item.trackingRecordId,
    );
    const englishByRecord = new Map(
      englishRows.map((row) => [
        row.tracking_record_id,
        fromViewEnglishRow(row),
      ]),
    );
    const componentsByVersion = groupBy(
      componentRows.map(toComponentMeta),
      (item) => item.versionId,
    );

    return rows.map((row) => {
      const components = (componentsByVersion.get(row.version_id) ?? []).map(
        ({ versionId: _ignored, ...rest }) => rest,
      );
      const positionById = new Map(
        components.map((component) => [component.id, component.position]),
      );
      const cutoffs = [...(cutoffsByRecord.get(row.id) ?? [])].sort(
        (a, b) =>
          (positionById.get(a.componentId) ?? 0) -
          (positionById.get(b.componentId) ?? 0),
      );
      return {
        record: fromViewRecordRow(row),
        beneficiaryName: row.beneficiary_name,
        documentNumber: row.document_number,
        periodCode: row.period_code,
        programName: row.program_name,
        components,
        cutoffGrades: cutoffs,
        englishRecord: englishByRecord.get(row.id) ?? null,
      };
    });
  }

  private async findIesIdOfRecord(id: string): Promise<string | null> {
    await this.assertConsolidatedViewsExist();
    const rows = await this.prisma.$queryRaw<{ ies_id: string }[]>(Prisma.sql`
      SELECT ies_id FROM public.v_tracking_records WHERE id = ${id} LIMIT 1`);
    return rows[0]?.ies_id ?? null;
  }

  private async assertConsolidatedViewsExist(): Promise<void> {
    const [{ found }] = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT to_regclass('public.v_tracking_records') IS NOT NULL AS found`;
    if (!found) {
      this.logger.error(
        'Consolidated view public.v_tracking_records is missing; cannot query tracking records across IES schemas.',
      );
      throw new InternalServerErrorException(
        'Consolidated tracking views are not available.',
      );
    }
  }

  private async onTenant<T>(
    iesId: string,
    tx: Transaction,
    work: (client: TenantClient) => Promise<T>,
  ): Promise<T> {
    if (tx) return work(tx as TenantClient);
    const client = await this.tenants.forIes(iesId);
    return client.$transaction((tenantTx) => work(tenantTx));
  }
}

function parseCutoffSnapshot(
  value: unknown,
): CutoffGradeHistorySnapshot | null {
  if (value === null || value === undefined) return null;
  const parsed = cutoffHistorySnapshotSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function toComponentMeta(row: ComponentMetaRow) {
  return {
    id: row.id,
    versionId: row.versionId,
    position: row.position,
    name: row.name,
    weightPct: decimalToNumber(row.weightPct),
    required: row.required,
  };
}

function buildConsolidatedWhere(
  filter: TrackingConsolidatedFilter,
): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (filter.iesId !== undefined) {
    conditions.push(Prisma.sql`tr.ies_id = ${filter.iesId}`);
  }
  if (filter.periodId !== undefined) {
    conditions.push(Prisma.sql`tr.period_id = ${filter.periodId}`);
  }
  if (filter.programId !== undefined) {
    conditions.push(Prisma.sql`tr.program_id = ${filter.programId}`);
  }
  if (filter.beneficiaryId !== undefined) {
    conditions.push(Prisma.sql`tr.beneficiary_id = ${filter.beneficiaryId}`);
  }
  if (filter.status !== undefined) {
    conditions.push(Prisma.sql`tr.status = ${filter.status}`);
  }
  if (filter.academicStatus === ACADEMIC_STATUS_IN_PROGRESS) {
    conditions.push(Prisma.sql`tr.academic_status IS NULL`);
  } else if (filter.academicStatus !== undefined) {
    conditions.push(Prisma.sql`tr.academic_status = ${filter.academicStatus}`);
  }
  if (filter.search !== undefined) {
    const pattern = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
    conditions.push(
      Prisma.sql`(b.full_name ILIKE ${pattern} OR b.document_number ILIKE ${pattern})`,
    );
  }
  return conditions.length > 0
    ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : Prisma.sql``;
}

function groupBy<T, K>(
  items: readonly T[],
  keyOf: (item: T) => K,
): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = map.get(key) ?? [];
    group.push(item);
    map.set(key, group);
  }
  return map;
}

function isUniqueViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2002';
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}
