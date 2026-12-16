import { Injectable } from '@nestjs/common';
import { GradingModelVersionStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import {
  EffectiveGradingModelDao,
  type ActiveModelAssignment,
} from './effective-grading-model.dao.js';

interface AssignmentWindowRow {
  versionId: string;
  programId: string | null;
  fromStartDate: Date;
  toStartDate: Date | null;
}

/** Reads `public.ies_grading_models` to resolve the version in force for a period. */
@Injectable()
export class PrismaEffectiveGradingModelDao extends EffectiveGradingModelDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findEffectiveVersionId(
    params: { iesId: string; programId: string; periodId: string },
    tx?: Transaction,
  ): Promise<string | null> {
    const assignments = await this.findEffectiveAssignmentsForIes(
      { iesId: params.iesId, periodId: params.periodId },
      tx,
    );
    const programMatch = assignments.find(
      (item) => item.programId === params.programId,
    );
    if (programMatch) return programMatch.versionId;

    return (
      assignments.find((item) => item.programId === null)?.versionId ?? null
    );
  }

  async findEffectiveAssignmentsForIes(
    params: { iesId: string; periodId: string },
    tx?: Transaction,
  ): Promise<ActiveModelAssignment[]> {
    const client = transactionClient(this.prisma, tx);
    const period = await client.academicPeriod.findUnique({
      where: { id: params.periodId },
      select: { startDate: true },
    });
    if (!period) return [];

    const rows = await client.iesGradingModel.findMany({
      where: {
        iesId: params.iesId,
        version: { status: GradingModelVersionStatus.PUBLISHED },
      },
      select: {
        versionId: true,
        programId: true,
        fromPeriod: { select: { startDate: true } },
        toPeriod: { select: { startDate: true } },
      },
    });

    const windows: AssignmentWindowRow[] = rows.map((row) => ({
      versionId: row.versionId,
      programId: row.programId,
      fromStartDate: row.fromPeriod.startDate,
      toStartDate: row.toPeriod?.startDate ?? null,
    }));

    return pickActiveAssignments(windows, period.startDate);
  }
}

function pickActiveAssignments(
  windows: readonly AssignmentWindowRow[],
  targetStartDate: Date,
): ActiveModelAssignment[] {
  const active = windows
    .filter(
      (row) =>
        row.fromStartDate <= targetStartDate &&
        (row.toStartDate === null || targetStartDate < row.toStartDate),
    )
    .sort((a, b) => b.fromStartDate.getTime() - a.fromStartDate.getTime());

  const byProgram = new Map<string | null, string>();
  for (const item of active) {
    if (!byProgram.has(item.programId)) {
      byProgram.set(item.programId, item.versionId);
    }
  }
  return [...byProgram.entries()].map(([programId, versionId]) => ({
    programId,
    versionId,
  }));
}
