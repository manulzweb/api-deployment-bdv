import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { PromotionResult } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { conflictOnDatabaseRule } from '../../../database/database-rule-conflict.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { isUniqueViolation } from '../../../database/unique-conflict.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { PromotionResult as TenantPromotionResult } from '../../../generated/prisma-tenant/client.js';
import { DuplicatePromotionError } from '../promotions.errors.js';
import type { Promotion, PromotionItem } from '../promotions.types.js';
import { openImprovementPlan } from './improvement.dao.js';
import {
  fromConsolidatedPromotionViewRow,
  toPromotion,
  toTenantJsonRules,
  type ConsolidatedPromotionViewRow,
  type TenantClient,
} from './promotion-row.js';
import {
  PromotionDao,
  type CreatePromotionData,
  type PromotionFilter,
} from './promotion.dao.js';

/** Persists promotions in each IES schema and reads them through `public.v_promotions`. */
@Injectable()
export class PrismaPromotionDao extends PromotionDao {
  private readonly logger = new Logger(PrismaPromotionDao.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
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
