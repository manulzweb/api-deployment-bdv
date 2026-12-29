import { IesDataUnavailableException } from '../../../common/exceptions/ies-data-unavailable.exception.js';
import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { conflictOnDuplicate } from '../../../database/unique-conflict.js';
import { Prisma } from '../../../generated/prisma/client.js';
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

  async realignOpenRecords(
    { iesId, programId, versionId }: GradingModelAssignment,
    from: Date,
    tx: Transaction,
  ) {
    const db = transactionClient(this.prisma, tx);
    const ies = await db.ies.findUniqueOrThrow({
      where: { id: iesId },
      select: {
        schemaName: true,
        schemaProvisionedAt: true,
        schemaUnavailableSince: true,
      },
    });
    if (!ies.schemaName) return [];
    if (ies.schemaUnavailableSince) {
      // Never provisioned: it has no sheets to realign yet.
      if (!ies.schemaProvisionedAt) return [];
      throw new IesDataUnavailableException([iesId]);
    }
    if (!/^ies_[a-z0-9_]{2,40}$/.test(ies.schemaName))
      throw new Error('Invalid tenant schema');
    const schema = Prisma.raw('"' + ies.schemaName + '"');
    const [table] = await db.$queryRaw<
      { present: boolean }[]
    >`SELECT to_regclass(${ies.schemaName + '.tracking_records'}) IS NOT NULL AS present`;
    if (!table.present) return [];
    // The periods first, as every other write of a sheet, so none closes meanwhile.
    await db.$queryRaw`
      SELECT id FROM public.academic_periods
       WHERE status='OPEN' AND start_date>=${from} ORDER BY id FOR SHARE`;
    // A program-specific assignment takes precedence over the institution default.
    const locked = await db.$queryRaw<{ id: string }[]>`
      SELECT t.id FROM ${schema}.tracking_records t
      JOIN public.academic_periods p ON p.id=t.period_id
      WHERE p.status='OPEN' AND p.start_date>=${from}
        AND t.status IN ('OPEN','CORRECTION_PENDING') AND t.version_id<>${versionId}
        AND (t.program_id=${programId} OR (${programId}::text IS NULL AND NOT EXISTS (
          SELECT 1 FROM public.ies_grading_models a
          JOIN public.academic_periods first_period ON first_period.id=a.from_period_id
          LEFT JOIN public.academic_periods last_period ON last_period.id=a.to_period_id
          WHERE a.ies_id=${iesId} AND a.program_id=t.program_id
            AND first_period.start_date<=p.start_date
            AND (last_period.id IS NULL OR last_period.start_date>p.start_date)
        )))
      ORDER BY t.id FOR UPDATE OF t`;
    if (!locked.length) return [];
    // Re-read grades after acquiring locks so concurrent submissions are visible.
    const rows = await db.$queryRaw<
      { id: string; previousVersion: string; graded: boolean }[]
    >`
      SELECT t.id,t.version_id AS "previousVersion",
      (t.final_grade IS NOT NULL OR t.estimated_grade IS NOT NULL
      OR EXISTS(SELECT 1 FROM ${schema}.cutoff_grades g WHERE g.tracking_record_id=t.id)
      OR EXISTS(SELECT 1 FROM ${schema}.subject_records s WHERE s.tracking_record_id=t.id AND s.grade IS NOT NULL)) AS graded
      FROM ${schema}.tracking_records t WHERE t.id=ANY(${locked.map((r) => r.id)}::text[])`;
    const empty = rows.filter((r) => !r.graded).map((r) => r.id);
    if (empty.length)
      await db.$executeRaw`UPDATE ${schema}.tracking_records SET version_id=${versionId}, updated_at=now() WHERE id=ANY(${empty}::text[])`;
    return rows;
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
