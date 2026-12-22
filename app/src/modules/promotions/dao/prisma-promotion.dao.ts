import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  PromotionResult,
  AcademicStatus,
  BeneficiaryStatus,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { conflictOnDatabaseRule } from '../../../database/database-rule-conflict.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type {
  PromotionClassification as TenantPromotionClassification,
  PromotionExceptionStatus as TenantPromotionExceptionStatus,
  PromotionResult as TenantPromotionResult,
} from '../../../generated/prisma-tenant/client.js';
import type {
  Promotion,
  PromotionEvaluation,
  PromotionEvaluationItem,
  PromotionException,
  PromotionExceptionItem,
  PromotionItem,
} from '../promotions.types.js';
import {
  decimalToNumber,
  fromConsolidatedEvaluationRow,
  fromConsolidatedExceptionRow,
  fromConsolidatedPromotionViewRow,
  toPromotion,
  toPromotionEvaluation,
  toPromotionException,
  toTenantJsonRules,
  type ConsolidatedEvaluationSqlRow,
  type ConsolidatedExceptionSqlRow,
  type ConsolidatedPromotionViewRow,
  type TenantClient,
} from './promotion-row.js';
import {
  DuplicatePromotionError,
  DuplicatePromotionExceptionError,
  PromotionDao,
  type AdjustPromotionEvaluationData,
  type CreatePromotionData,
  type CreatePromotionExceptionData,
  type IesPromotionTarget,
  type PromotionCandidateData,
  type PromotionEvaluationFilter,
  type PromotionExceptionFilter,
  type PromotionFilter,
  type ReviewPromotionExceptionData,
  type UpsertPromotionEvaluationData,
} from './promotion.dao.js';

import { openImprovementPlan } from './improvement.dao.js';

const TENANT_SCHEMA_NAME = /^ies_[a-z0-9_]{2,40}$/;

/**
 * Persists promotion evaluations, exceptions, and executions per IES schema
 * while exposing consolidated cross-IES read queries for Secretariat and IES roles.
 */
@Injectable()
export class PrismaPromotionDao extends PromotionDao {
  private readonly logger = new Logger(PrismaPromotionDao.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async findAllIesWithSchemas(): Promise<IesPromotionTarget[]> {
    return this.findTenantSchemasWithTable('promotion_evaluations');
  }

  async findEvaluationCandidatesInIes(
    iesId: string,
    periodId: string,
    beneficiaryIds?: string[],
  ): Promise<PromotionCandidateData[]> {
    const client = await this.tenants.forIes(iesId);
    const beneficiaries = await client.beneficiary.findMany({
      where: {
        status: BeneficiaryStatus.ACTIVE,
        ...(beneficiaryIds &&
          beneficiaryIds.length > 0 && { id: { in: beneficiaryIds } }),
      },
      include: {
        trackingRecords: {
          where: { periodId },
          include: { englishRecord: true },
        },
        promotions: {
          where: { periodId },
          select: { id: true },
        },
      },
      orderBy: [{ fullName: 'asc' }],
    });

    if (beneficiaries.length === 0) return [];

    const programIds = [
      ...new Set(beneficiaries.map((item) => item.programId)),
    ];
    const programs = await this.prisma.program.findMany({
      where: { id: { in: programIds } },
      select: { id: true, name: true, durationSemesters: true },
    });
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
        hasPromotion: beneficiary.promotions.length > 0,
      };
    });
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
    const targets = await this.findTenantSchemasWithTable(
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
    const targets = await this.findTenantSchemasWithTable(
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

  async createExceptionInIes(
    iesId: string,
    data: CreatePromotionExceptionData,
    tx: Transaction,
  ): Promise<PromotionException> {
    try {
      const created = await conflictOnDatabaseRule(
        (tx as TenantClient).promotionException.create({
          data: {
            evaluationId: data.evaluationId,
            beneficiaryId: data.beneficiaryId,
            periodId: data.periodId,
            reason: data.reason,
            requestedById: data.requestedById,
            requestedAt: data.requestedAt,
          },
        }),
      );
      return toPromotionException(iesId, created);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DuplicatePromotionExceptionError(
          data.beneficiaryId,
          data.periodId,
        );
      }
      throw error;
    }
  }

  async findExceptionById(id: string): Promise<PromotionExceptionItem | null> {
    const targets = await this.findTenantSchemasWithTable(
      'promotion_exceptions',
    );
    if (targets.length === 0) return null;

    const unionSql = buildExceptionUnionSql(targets);
    const rows = await this.prisma.$queryRaw<ConsolidatedExceptionSqlRow[]>(
      Prisma.sql`SELECT * FROM (${unionSql}) AS exc WHERE exc.id = ${id} LIMIT 1`,
    );
    return rows[0] ? fromConsolidatedExceptionRow(rows[0]) : null;
  }

  async findExceptionForUpdate(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<PromotionException | null> {
    const client = tx as TenantClient;
    const schema = await this.tenants.schemaOf(iesId);
    const locked = await client.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT id FROM ${Prisma.raw(`"${schema}"`)}.promotion_exceptions WHERE id = ${id} FOR UPDATE`,
    );
    if (locked.length === 0) return null;

    const row = await client.promotionException.findUnique({ where: { id } });
    return row ? toPromotionException(iesId, row) : null;
  }

  async findExceptionByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<PromotionException | null> {
    const client = tx ? (tx as TenantClient) : await this.tenants.forIes(iesId);
    const row = await client.promotionException.findUnique({
      where: { beneficiaryId_periodId: { beneficiaryId, periodId } },
    });
    return row ? toPromotionException(iesId, row) : null;
  }

  async reviewExceptionInIes(
    iesId: string,
    id: string,
    data: ReviewPromotionExceptionData,
    tx: Transaction,
  ): Promise<PromotionException> {
    const updated = await conflictOnDatabaseRule(
      (tx as TenantClient).promotionException.update({
        where: { id },
        data: {
          status: data.status as TenantPromotionExceptionStatus,
          reviewedById: data.reviewedById,
          reviewedAt: data.reviewedAt,
          reviewComment: data.reviewComment,
        },
      }),
    );
    return toPromotionException(iesId, updated);
  }

  async findExceptionsConsolidated(
    filter: PromotionExceptionFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<PromotionExceptionItem>> {
    const targets = await this.findTenantSchemasWithTable(
      'promotion_exceptions',
      filter.iesId,
    );
    if (targets.length === 0) {
      return { data: [], total: 0 };
    }

    const unionSql = buildExceptionUnionSql(targets);
    const where = buildExceptionWhere(filter);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ConsolidatedExceptionSqlRow[]>(Prisma.sql`
        SELECT *
          FROM (${unionSql}) AS exc
          ${where}
         ORDER BY exc.requested_at DESC, exc.beneficiary_name ASC, exc.id ASC
         LIMIT ${limit} OFFSET ${(page - 1) * limit}`),
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count
          FROM (${unionSql}) AS exc
          ${where}`),
    ]);

    return {
      data: rows.map(fromConsolidatedExceptionRow),
      total: Number(totals[0]?.count ?? 0),
    };
  }

  async createPromotionInIes(
    iesId: string,
    data: CreatePromotionData,
    tx: Transaction,
  ): Promise<Promotion> {
    try {
      const created = await conflictOnDatabaseRule(
        (tx as TenantClient).promotion.create({
          data: {
            beneficiaryId: data.beneficiaryId,
            periodId: data.periodId,
            trackingRecordId: data.trackingRecordId,
            previousSemester: data.previousSemester,
            newSemester: data.newSemester,
            result: data.result as TenantPromotionResult,
            evaluatedRules: toTenantJsonRules(data.evaluatedRules),
            notes: data.notes,
            registeredById: data.registeredById,
            approvedById: data.approvedById,
          },
        }),
      );
      if (created.result === PromotionResult.NOT_PROMOTED) {
        await openImprovementPlan(tx as TenantClient, created);
      }
      return toPromotion(iesId, created);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DuplicatePromotionError(data.beneficiaryId, data.periodId);
      }
      throw error;
    }
  }

  async findPromotionByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<Promotion | null> {
    const client = tx ? (tx as TenantClient) : await this.tenants.forIes(iesId);
    const row = await client.promotion.findUnique({
      where: { beneficiaryId_periodId: { beneficiaryId, periodId } },
    });
    return row ? toPromotion(iesId, row) : null;
  }

  async findPromotionById(id: string): Promise<PromotionItem | null> {
    await this.assertConsolidatedViewsExist();
    const rows = await this.prisma.$queryRaw<ConsolidatedPromotionViewRow[]>(
      Prisma.sql`
        SELECT pr.*,
               i.name AS ies_name,
               b.full_name AS beneficiary_name,
               b.document_number,
               b.status::text AS beneficiary_status,
               b.program_id,
               p.name AS program_name,
               ap.code AS period_code,
               ur.name AS registered_by_name,
               ua.name AS approved_by_name
          FROM public.v_promotions pr
          JOIN public.ies i ON i.id = pr.ies_id
          JOIN public.v_beneficiaries b ON b.id = pr.beneficiary_id
          JOIN public.programs p ON p.id = b.program_id
          JOIN public.academic_periods ap ON ap.id = pr.period_id
          LEFT JOIN public."user" ur ON ur.id = pr.registered_by_id
          LEFT JOIN public."user" ua ON ua.id = pr.approved_by_id
         WHERE pr.id = ${id}
         LIMIT 1`,
    );
    return rows[0] ? fromConsolidatedPromotionViewRow(rows[0]) : null;
  }

  async findPromotionsConsolidated(
    filter: PromotionFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<PromotionItem>> {
    await this.assertConsolidatedViewsExist();

    const from = Prisma.sql`
      FROM public.v_promotions pr
      JOIN public.ies i ON i.id = pr.ies_id
      JOIN public.v_beneficiaries b ON b.id = pr.beneficiary_id
      JOIN public.programs p ON p.id = b.program_id
      JOIN public.academic_periods ap ON ap.id = pr.period_id
      LEFT JOIN public."user" ur ON ur.id = pr.registered_by_id
      LEFT JOIN public."user" ua ON ua.id = pr.approved_by_id
    `;
    const where = buildPromotionWhere(filter);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ConsolidatedPromotionViewRow[]>(Prisma.sql`
        SELECT pr.*,
               i.name AS ies_name,
               b.full_name AS beneficiary_name,
               b.document_number,
               b.status::text AS beneficiary_status,
               b.program_id,
               p.name AS program_name,
               ap.code AS period_code,
               ur.name AS registered_by_name,
               ua.name AS approved_by_name
          ${from}
          ${where}
         ORDER BY pr.created_at DESC, b.full_name ASC, pr.id ASC
         LIMIT ${limit} OFFSET ${(page - 1) * limit}`),
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count
          ${from}
          ${where}`),
    ]);

    return {
      data: rows.map(fromConsolidatedPromotionViewRow),
      total: Number(totals[0]?.count ?? 0),
    };
  }

  private async findTenantSchemasWithTable(
    tableName: 'promotion_evaluations' | 'promotion_exceptions',
    iesId?: string,
  ): Promise<IesPromotionTarget[]> {
    const rows = await this.prisma.$queryRaw<IesPromotionTarget[]>(Prisma.sql`
      SELECT i.id,
             i.name,
             i.schema_name AS "schemaName"
        FROM public.ies i
        JOIN information_schema.tables t
          ON t.table_schema = i.schema_name
         AND t.table_name = ${tableName}
       WHERE i.schema_name IS NOT NULL
         ${iesId !== undefined ? Prisma.sql`AND i.id = ${iesId}` : Prisma.empty}
       ORDER BY i.name ASC`);
    return rows.filter((row) => TENANT_SCHEMA_NAME.test(row.schemaName));
  }

  private async assertConsolidatedViewsExist(): Promise<void> {
    const [{ found }] = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT to_regclass('public.v_promotions') IS NOT NULL AS found`;
    if (!found) {
      this.logger.error(
        'Consolidated view public.v_promotions is missing; cannot query promotions across IES schemas.',
      );
      throw new InternalServerErrorException(
        'Consolidated promotion views are unavailable.',
      );
    }
  }
}

function buildEvaluationUnionSql(targets: IesPromotionTarget[]): Prisma.Sql {
  const branches = targets.map((target) => {
    const schema = Prisma.raw(`"${target.schemaName}"`);
    return Prisma.sql`
      SELECT ${target.id}::text AS ies_id,
             ${target.name}::text AS ies_name,
             pe.id,
             pe.beneficiary_id,
             pe.period_id,
             pe.tracking_record_id,
             pe.current_semester,
             pe.program_duration_semesters,
             pe.computed_classification::text AS computed_classification,
             pe.effective_classification::text AS effective_classification,
             pe.evaluated_rules,
             pe.manual_adjustment_reason,
             pe.adjusted_by_id,
             pe.adjusted_at,
             pe.evaluated_at,
             pe.updated_at,
             b.full_name AS beneficiary_name,
             b.document_number,
             b.status::text AS beneficiary_status,
             b.program_id,
             p.name AS program_name,
             ap.code AS period_code,
             ap.start_date AS period_start_date,
             tr.status::text AS tracking_status,
             tr.final_grade,
             tr.normalized_grade,
             tr.academic_status::text AS academic_status,
             tr.failed_subjects,
             tr.attendance_pct,
             er.passed AS english_passed,
             EXISTS (
               SELECT 1
                 FROM ${schema}."self_reports" sr
                WHERE sr.beneficiary_id = pe.beneficiary_id
                  AND sr.period_id = pe.period_id
             ) AS self_report_submitted,
             ua.name AS adjusted_by_name,
             px.id AS exception_id,
             px.status::text AS exception_status,
             px.reason AS exception_reason,
             px.requested_by_id AS exception_requested_by_id,
             px.requested_at AS exception_requested_at,
             px.reviewed_by_id AS exception_reviewed_by_id,
             px.reviewed_at AS exception_reviewed_at,
             px.review_comment AS exception_review_comment,
             pr.id AS promotion_id,
             pr.result::text AS promotion_result,
             pr.previous_semester AS promotion_previous_semester,
             pr.new_semester AS promotion_new_semester,
             pr.notes AS promotion_notes,
             pr.registered_by_id AS promotion_registered_by_id,
             pr.approved_by_id AS promotion_approved_by_id,
             pr.created_at AS promotion_created_at
        FROM ${schema}."promotion_evaluations" pe
        JOIN ${schema}."beneficiaries" b ON b.id = pe.beneficiary_id
        JOIN public.academic_periods ap ON ap.id = pe.period_id
        JOIN public.programs p ON p.id = b.program_id
        LEFT JOIN ${schema}."tracking_records" tr ON tr.id = pe.tracking_record_id
        LEFT JOIN ${schema}."english_records" er ON er.tracking_record_id = tr.id
        LEFT JOIN public."user" ua ON ua.id = pe.adjusted_by_id
        LEFT JOIN ${schema}."promotion_exceptions" px ON px.evaluation_id = pe.id
        LEFT JOIN ${schema}."promotions" pr
          ON pr.beneficiary_id = pe.beneficiary_id
         AND pr.period_id = pe.period_id`;
  });
  return Prisma.join(branches, ' UNION ALL ');
}

function buildExceptionUnionSql(targets: IesPromotionTarget[]): Prisma.Sql {
  const branches = targets.map((target) => {
    const schema = Prisma.raw(`"${target.schemaName}"`);
    return Prisma.sql`
      SELECT ${target.id}::text AS ies_id,
             ${target.name}::text AS ies_name,
             px.id,
             px.evaluation_id,
             px.beneficiary_id,
             px.period_id,
             px.reason,
             px.status::text AS status,
             px.requested_by_id,
             px.requested_at,
             px.reviewed_by_id,
             px.reviewed_at,
             px.review_comment,
             px.created_at,
             px.updated_at,
             b.full_name AS beneficiary_name,
             b.document_number,
             b.program_id,
             p.name AS program_name,
             ap.code AS period_code,
             pe.current_semester,
             pe.program_duration_semesters,
             pe.computed_classification::text AS computed_classification,
             pe.effective_classification::text AS effective_classification,
             ur.name AS requested_by_name,
             uv.name AS reviewed_by_name
        FROM ${schema}."promotion_exceptions" px
        JOIN ${schema}."promotion_evaluations" pe ON pe.id = px.evaluation_id
        JOIN ${schema}."beneficiaries" b ON b.id = px.beneficiary_id
        JOIN public.academic_periods ap ON ap.id = px.period_id
        JOIN public.programs p ON p.id = b.program_id
        LEFT JOIN public."user" ur ON ur.id = px.requested_by_id
        LEFT JOIN public."user" uv ON uv.id = px.reviewed_by_id`;
  });
  return Prisma.join(branches, ' UNION ALL ');
}

function buildEvaluationWhere(filter: PromotionEvaluationFilter): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (filter.iesId !== undefined) {
    conditions.push(Prisma.sql`eval.ies_id = ${filter.iesId}`);
  }
  if (filter.periodId !== undefined) {
    conditions.push(Prisma.sql`eval.period_id = ${filter.periodId}`);
  }
  if (filter.programId !== undefined) {
    conditions.push(Prisma.sql`eval.program_id = ${filter.programId}`);
  }
  if (filter.beneficiaryId !== undefined) {
    conditions.push(Prisma.sql`eval.beneficiary_id = ${filter.beneficiaryId}`);
  }
  if (filter.classification !== undefined) {
    conditions.push(
      Prisma.sql`eval.effective_classification = ${filter.classification}`,
    );
  }
  if (filter.exceptionStatus !== undefined) {
    conditions.push(
      Prisma.sql`eval.exception_status = ${filter.exceptionStatus}`,
    );
  }
  if (filter.pendingExecutionOnly === true) {
    conditions.push(Prisma.sql`eval.promotion_id IS NULL`);
  }
  if (filter.search !== undefined) {
    const pattern = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
    conditions.push(
      Prisma.sql`(eval.beneficiary_name ILIKE ${pattern} OR eval.document_number ILIKE ${pattern})`,
    );
  }
  return conditions.length > 0
    ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : Prisma.sql``;
}

function buildExceptionWhere(filter: PromotionExceptionFilter): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (filter.iesId !== undefined) {
    conditions.push(Prisma.sql`exc.ies_id = ${filter.iesId}`);
  }
  if (filter.periodId !== undefined) {
    conditions.push(Prisma.sql`exc.period_id = ${filter.periodId}`);
  }
  if (filter.beneficiaryId !== undefined) {
    conditions.push(Prisma.sql`exc.beneficiary_id = ${filter.beneficiaryId}`);
  }
  if (filter.status !== undefined) {
    conditions.push(Prisma.sql`exc.status = ${filter.status}`);
  }
  if (filter.search !== undefined) {
    const pattern = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
    conditions.push(
      Prisma.sql`(exc.beneficiary_name ILIKE ${pattern} OR exc.document_number ILIKE ${pattern})`,
    );
  }
  return conditions.length > 0
    ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : Prisma.sql``;
}

function buildPromotionWhere(filter: PromotionFilter): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (filter.iesId !== undefined) {
    conditions.push(Prisma.sql`pr.ies_id = ${filter.iesId}`);
  }
  if (filter.periodId !== undefined) {
    conditions.push(Prisma.sql`pr.period_id = ${filter.periodId}`);
  }
  if (filter.programId !== undefined) {
    conditions.push(Prisma.sql`b.program_id = ${filter.programId}`);
  }
  if (filter.beneficiaryId !== undefined) {
    conditions.push(Prisma.sql`pr.beneficiary_id = ${filter.beneficiaryId}`);
  }
  if (filter.result !== undefined) {
    conditions.push(Prisma.sql`pr.result = ${filter.result}`);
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
