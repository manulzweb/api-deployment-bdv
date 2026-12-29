import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { CondonationPlanStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { Prisma as TenantPrisma } from '../../../generated/prisma-tenant/client.js';
import type { PlanVersion } from '../condonation-plans.types.js';
import { planSnapshotSchema } from './plan-rows.schema.js';
import {
  PlanVersionDao,
  type NewPlanVersion,
  type PlanVersionOutcome,
} from './plan-version.dao.js';

type TenantClient = TenantPrisma.TransactionClient;
type StoredVersion = TenantPrisma.CondonationPlanVersionGetPayload<object>;

/** Plan versions in the schema of the IES of the transaction. */
@Injectable()
export class PrismaPlanVersionDao extends PlanVersionDao {
  async create(data: NewPlanVersion, tx: Transaction): Promise<PlanVersion> {
    const row = await (tx as TenantClient).condonationPlanVersion.create({
      data: {
        planId: data.planId,
        version: data.version,
        content: data.content as unknown as TenantPrisma.InputJsonObject,
        status: CondonationPlanStatus.IN_REVIEW,
        submittedById: data.submittedById,
      },
    });
    return toVersion(row);
  }

  async recordOutcome(
    planId: string,
    version: number,
    outcome: PlanVersionOutcome,
    tx: Transaction,
  ): Promise<void> {
    await (tx as TenantClient).condonationPlanVersion.updateMany({
      where: { planId, version, status: CondonationPlanStatus.IN_REVIEW },
      data: outcome,
    });
  }

  async findLatest(
    planIds: readonly string[],
    tx: Transaction,
  ): Promise<PlanVersion[]> {
    const rows = await (tx as TenantClient).condonationPlanVersion.findMany({
      where: { planId: { in: [...planIds] } },
      orderBy: { version: 'desc' },
      distinct: ['planId'],
    });
    return rows.map(toVersion);
  }

  async findByPlan(
    planId: string,
    { page, limit }: PaginationQueryDto,
    tx: Transaction,
  ): Promise<PageRows<PlanVersion>> {
    const client = tx as TenantClient;
    const [rows, total] = await Promise.all([
      client.condonationPlanVersion.findMany({
        where: { planId },
        orderBy: { version: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.condonationPlanVersion.count({ where: { planId } }),
    ]);
    return { data: rows.map(toVersion), total };
  }
}

function toVersion(row: StoredVersion): PlanVersion {
  // Snapshots written before HU-15 have another shape: they show no content.
  const content = planSnapshotSchema.safeParse(row.content);
  return {
    id: row.id,
    planId: row.planId,
    version: row.version,
    status: row.status as CondonationPlanStatus,
    comment: row.comment,
    content: content.success ? content.data : null,
    submittedById: row.submittedById,
    submittedAt: row.submittedAt,
  };
}
