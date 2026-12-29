import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  BeneficiaryStatus,
  PromotionResult,
  type AcademicStatus,
  type TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { conflictOnDatabaseRule } from '../../../database/database-rule-conflict.js';
import { holdPeriod, type PeriodState } from '../../../database/hold-period.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { PromotionClassification as TenantPromotionClassification } from '../../../generated/prisma-tenant/client.js';
import type {
  PromotionEvaluation,
  PromotionEvaluationItem,
} from '../promotions.types.js';
import {
  PromotionEvaluationDao,
  type AdjustPromotionEvaluationData,
  type IesPromotionTarget,
  type PromotionCandidateData,
  type PromotionEvaluationFilter,
  type UpsertPromotionEvaluationData,
} from './promotion-evaluation.dao.js';
import {
  buildEvaluationUnionSql,
  buildEvaluationWhere,
} from './promotion-evaluation.sql.js';
import {
  decimalToNumber,
  fromConsolidatedEvaluationRow,
  toPromotionEvaluation,
  toTenantJsonRules,
  type ConsolidatedEvaluationSqlRow,
  type TenantClient,
} from './promotion-row.js';
import { findTenantSchemasWithTable } from './promotion-schemas.js';

/** Persists the evaluations in each IES schema and reads them across all of them. */
@Injectable()
export class PrismaPromotionEvaluationDao extends PromotionEvaluationDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async findAllIesWithSchemas(): Promise<IesPromotionTarget[]> {
    return findTenantSchemasWithTable(
      this.prisma,
      'promotion_evaluations',
      undefined,
      { onlyReadable: false },
    );
  }

  async findEvaluationCandidatesInIes(
    iesId: string,
    periodId: string,
    beneficiaryIds?: string[],
    tx?: Transaction,
  ): Promise<PromotionCandidateData[]> {
    const client = tx ? (tx as TenantClient) : await this.tenants.forIes(iesId);
    const beneficiaries = await client.beneficiary.findMany({
      where: {
        ...(beneficiaryIds && beneficiaryIds.length > 0
          ? {
              id: { in: beneficiaryIds },
              // Named students who graduated in this period are still found.
              OR: [
                { status: BeneficiaryStatus.ACTIVE },
                { promotions: { some: { periodId } } },
              ],
            }
          : { status: BeneficiaryStatus.ACTIVE }),
      },
      include: {
        trackingRecords: {
          where: { periodId },
          include: { englishRecord: true },
        },
        promotions: {
          where: { periodId },
          select: { result: true },
        },
      },
      // The id too: two executions lock the students in the same order.
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });

    if (beneficiaries.length === 0) return [];

    const programIds = [
      ...new Set(beneficiaries.map((item) => item.programId)),
    ];
    // Raw SQL: the tenant client has no models of `public`.
    const programs = await client.$queryRaw<
      { id: string; name: string; durationSemesters: number }[]
    >`SELECT id, name, duration_semesters AS "durationSemesters"
         FROM public.programs WHERE id = ANY(${programIds}::text[])`;
    const programsById = new Map(
      programs.map((program) => [program.id, program]),
    );

    return beneficiaries.map((beneficiary) => {
      const tracking = beneficiary.trackingRecords[0] ?? null;
      const program = programsById.get(beneficiary.programId);
      return {
        iesId,
        beneficiaryId: beneficiary.id,
        beneficiaryName: beneficiary.fullName,
        documentNumber: beneficiary.documentNumber,
        beneficiaryStatus: beneficiary.status as BeneficiaryStatus,
        programId: beneficiary.programId,
        programName: program?.name ?? 'Programa',
        currentSemester: beneficiary.currentSemester,
        programDurationSemesters:
          program?.durationSemesters ?? beneficiary.currentSemester,
        tracking: tracking
          ? {
              id: tracking.id,
              versionId: tracking.versionId,
              status: tracking.status as TrackingRecordStatus,
              finalGrade: decimalToNumber(tracking.finalGrade),
              normalizedGrade: decimalToNumber(tracking.normalizedGrade),
              academicStatus:
                (tracking.academicStatus as AcademicStatus | null) ?? null,
              failedSubjects: tracking.failedSubjects,
              attendancePct: decimalToNumber(tracking.attendancePct),
              englishPassed: tracking.englishRecord?.passed ?? null,
            }
          : null,
        promotionResult:
          (beneficiary.promotions[0]?.result as PromotionResult | undefined) ??
          null,
      };
    });
  }

  holdPeriod(
    target: { iesId: string; periodId: string },
    tx: Transaction,
  ): Promise<PeriodState> {
    return holdPeriod(target, tx);
  }

  async lockEvaluationsInIes(
    iesId: string,
    periodId: string,
    tx: Transaction,
  ): Promise<void> {
    const key = JSON.stringify(['promotion-evaluations', iesId, periodId]);
    await (tx as TenantClient)
      .$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }

  async upsertEvaluationInIes(
    iesId: string,
    data: UpsertPromotionEvaluationData,
    tx: Transaction,
  ): Promise<PromotionEvaluation> {
    const client = tx as TenantClient;
    const schema = await this.tenants.schemaOf(iesId);
    await client.$queryRaw(
      Prisma.sql`SELECT id FROM ${Prisma.raw(`"${schema}"`)}.promotion_evaluations WHERE beneficiary_id = ${data.beneficiaryId} AND period_id = ${data.periodId} FOR UPDATE`,
    );

    const existing = await client.promotionEvaluation.findUnique({
      where: {
        beneficiaryId_periodId: {
          beneficiaryId: data.beneficiaryId,
          periodId: data.periodId,
        },
      },
    });

    const rulesJson = toTenantJsonRules(data.evaluatedRules);
    if (!existing) {
      const created = await conflictOnDatabaseRule(
        client.promotionEvaluation.create({
          data: {
            beneficiaryId: data.beneficiaryId,
            periodId: data.periodId,
            trackingRecordId: data.trackingRecordId,
            currentSemester: data.currentSemester,
            programDurationSemesters: data.programDurationSemesters,
            computedClassification:
              data.computedClassification as TenantPromotionClassification,
            effectiveClassification:
              data.computedClassification as TenantPromotionClassification,
            evaluatedRules: rulesJson,
          },
        }),
      );
      return toPromotionEvaluation(iesId, created);
    }

    const updated = await conflictOnDatabaseRule(
      client.promotionEvaluation.update({
        where: { id: existing.id },
        data: {
          trackingRecordId: data.trackingRecordId,
          currentSemester: data.currentSemester,
          programDurationSemesters: data.programDurationSemesters,
          computedClassification:
            data.computedClassification as TenantPromotionClassification,
          // Preserve an explicit human classification override on idempotent re-evaluation.
          ...(existing.manualAdjustmentReason === null && {
            effectiveClassification:
              data.computedClassification as TenantPromotionClassification,
          }),
          evaluatedRules: rulesJson,
          evaluatedAt: new Date(),
        },
      }),
    );
    return toPromotionEvaluation(iesId, updated);
  }

  async findEvaluationById(
    id: string,
  ): Promise<PromotionEvaluationItem | null> {
    const targets = await findTenantSchemasWithTable(
      this.prisma,
      'promotion_evaluations',
    );
    if (targets.length === 0) return null;

    const unionSql = buildEvaluationUnionSql(targets);
    const rows = await this.prisma.$queryRaw<ConsolidatedEvaluationSqlRow[]>(
      Prisma.sql`SELECT * FROM (${unionSql}) AS eval WHERE eval.id = ${id} LIMIT 1`,
    );
    return rows[0] ? fromConsolidatedEvaluationRow(rows[0]) : null;
  }

  async findEvaluationForUpdate(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<PromotionEvaluation | null> {
    const client = tx as TenantClient;
    const schema = await this.tenants.schemaOf(iesId);
    const locked = await client.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT id FROM ${Prisma.raw(`"${schema}"`)}.promotion_evaluations WHERE id = ${id} FOR UPDATE`,
    );
    if (locked.length === 0) return null;

    const row = await client.promotionEvaluation.findUnique({ where: { id } });
    return row ? toPromotionEvaluation(iesId, row) : null;
  }

  async findEvaluationByBeneficiaryAndPeriodForUpdate(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx: Transaction,
  ): Promise<PromotionEvaluation | null> {
    const client = tx as TenantClient;
    const schema = await this.tenants.schemaOf(iesId);
    const locked = await client.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT id FROM ${Prisma.raw(`"${schema}"`)}.promotion_evaluations WHERE beneficiary_id = ${beneficiaryId} AND period_id = ${periodId} FOR UPDATE`,
    );
    if (locked.length === 0) return null;

    const row = await client.promotionEvaluation.findUnique({
      where: { beneficiaryId_periodId: { beneficiaryId, periodId } },
    });
    return row ? toPromotionEvaluation(iesId, row) : null;
  }

  async updateEvaluationAdjustment(
    iesId: string,
    id: string,
    data: AdjustPromotionEvaluationData,
    tx: Transaction,
  ): Promise<PromotionEvaluation> {
    const updated = await conflictOnDatabaseRule(
      (tx as TenantClient).promotionEvaluation.update({
        where: { id },
        data: {
          effectiveClassification:
            data.effectiveClassification as TenantPromotionClassification,
          manualAdjustmentReason: data.manualAdjustmentReason,
          adjustedById: data.adjustedById,
          adjustedAt: data.adjustedAt,
        },
      }),
    );
    return toPromotionEvaluation(iesId, updated);
  }

  async findEvaluationsConsolidated(
    filter: PromotionEvaluationFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<PromotionEvaluationItem>> {
    const targets = await findTenantSchemasWithTable(
      this.prisma,
      'promotion_evaluations',
      filter.iesId,
    );
    if (targets.length === 0) {
      return { data: [], total: 0 };
    }

    const unionSql = buildEvaluationUnionSql(targets);
    const where = buildEvaluationWhere(filter);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ConsolidatedEvaluationSqlRow[]>(Prisma.sql`
        SELECT *
          FROM (${unionSql}) AS eval
          ${where}
         ORDER BY eval.period_start_date DESC, eval.beneficiary_name ASC, eval.id ASC
         LIMIT ${limit} OFFSET ${(page - 1) * limit}`),
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count
          FROM (${unionSql}) AS eval
          ${where}`),
    ]);

    return {
      data: rows.map(fromConsolidatedEvaluationRow),
      total: Number(totals[0]?.count ?? 0),
    };
  }
}
