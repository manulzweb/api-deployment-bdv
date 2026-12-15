import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { conflictOnDuplicate } from '../../../database/unique-conflict.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { GradingModelAssignment } from '../grading-models.types.js';
import {
  GradingModelAssignmentDao,
  type AssignmentTarget,
  type NewAssignment,
} from './grading-model-assignment.dao.js';

const DUPLICATE_START =
  'The IES already has a grading model starting in that period.';

/** Grading model versions in force for each IES (`ies_grading_models`). */
@Injectable()
export class PrismaGradingModelAssignmentDao extends GradingModelAssignmentDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(
    data: NewAssignment,
    tx?: Transaction,
  ): Promise<GradingModelAssignment> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).iesGradingModel.create({ data }),
      DUPLICATE_START,
    );
    return toAssignment(row);
  }

  async findById(
    id: string,
    tx?: Transaction,
  ): Promise<GradingModelAssignment | null> {
    const row = await transactionClient(
      this.prisma,
      tx,
    ).iesGradingModel.findUnique({ where: { id } });
    return row && toAssignment(row);
  }

  async findByIes(
    iesId: string,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<GradingModelAssignment>> {
    const where = { iesId };
    const [rows, total] = await Promise.all([
      this.prisma.iesGradingModel.findMany({
        where,
        orderBy: [{ registeredAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.iesGradingModel.count({ where }),
    ]);
    return { data: rows.map(toAssignment), total };
  }

  async findByTarget(
    { iesId, programId }: AssignmentTarget,
    tx?: Transaction,
  ): Promise<GradingModelAssignment[]> {
    const rows = await transactionClient(
      this.prisma,
      tx,
    ).iesGradingModel.findMany({ where: { iesId, programId } });
    return rows.map(toAssignment);
  }

  async existsForIes(iesId: string, tx?: Transaction): Promise<boolean> {
    const count = await transactionClient(
      this.prisma,
      tx,
    ).iesGradingModel.count({ where: { iesId } });
    return count > 0;
  }

  async setEndPeriod(
    id: string,
    toPeriodId: string,
    tx?: Transaction,
  ): Promise<GradingModelAssignment> {
    const row = await transactionClient(this.prisma, tx).iesGradingModel.update(
      { where: { id }, data: { toPeriodId } },
    );
    return toAssignment(row);
  }
}

function toAssignment(
  row: Prisma.IesGradingModelGetPayload<object>,
): GradingModelAssignment {
  return {
    id: row.id,
    iesId: row.iesId,
    programId: row.programId,
    versionId: row.versionId,
    fromPeriodId: row.fromPeriodId,
    toPeriodId: row.toPeriodId,
    reason: row.reason,
    registeredById: row.registeredById,
    // The table keeps only registered_at: it is never updated.
    createdAt: row.registeredAt,
    updatedAt: row.registeredAt,
  };
}
