import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { conflictOnDatabaseRule } from '../../../database/database-rule-conflict.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { isUniqueViolation } from '../../../database/unique-conflict.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { PromotionExceptionStatus as TenantPromotionExceptionStatus } from '../../../generated/prisma-tenant/client.js';
import { DuplicatePromotionExceptionError } from '../promotions.errors.js';
import type {
  PromotionException,
  PromotionExceptionItem,
} from '../promotions.types.js';
import {
  PromotionExceptionDao,
  type CreatePromotionExceptionData,
  type PromotionExceptionFilter,
  type ReviewPromotionExceptionData,
} from './promotion-exception.dao.js';
import {
  buildExceptionUnionSql,
  buildExceptionWhere,
} from './promotion-exception.sql.js';
import {
  fromConsolidatedExceptionRow,
  toPromotionException,
  type ConsolidatedExceptionSqlRow,
  type TenantClient,
} from './promotion-row.js';
import { findTenantSchemasWithTable } from './promotion-schemas.js';

/** Persists exception requests in each IES schema and reads them across all of them. */
@Injectable()
export class PrismaPromotionExceptionDao extends PromotionExceptionDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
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
    const targets = await findTenantSchemasWithTable(
      this.prisma,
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
    const targets = await findTenantSchemasWithTable(
      this.prisma,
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
}
