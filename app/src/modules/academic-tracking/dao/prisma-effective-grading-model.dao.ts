import { Injectable } from '@nestjs/common';
import { GradingModelVersionStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import {
  EffectiveGradingModelDao,
  pickEffectiveVersionId,
  type ActiveModelAssignment,
} from './effective-grading-model.dao.js';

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
    return pickEffectiveVersionId(assignments, params.programId);
  }

  /**
   * One assignment per program (and the one of the IES, without program): the
   * latest that started. Raw SQL because `tx` may be a tenant transaction,
   * whose client has no models of `public`.
   */
  findEffectiveAssignmentsForIes(
    { iesId, periodId }: { iesId: string; periodId: string },
    tx?: Transaction,
  ): Promise<ActiveModelAssignment[]> {
    return transactionClient(this.prisma, tx).$queryRaw<
      ActiveModelAssignment[]
    >`
      SELECT DISTINCT ON (a.program_id)
             a.version_id AS "versionId", a.program_id AS "programId"
        FROM public.ies_grading_models a
        JOIN public.academic_periods target ON target.id = ${periodId}
        JOIN public.grading_model_versions v ON v.id = a.version_id
        JOIN public.academic_periods first ON first.id = a.from_period_id
        LEFT JOIN public.academic_periods last ON last.id = a.to_period_id
       WHERE a.ies_id = ${iesId}
         AND v.status::text = ${GradingModelVersionStatus.PUBLISHED}
         AND first.start_date <= target.start_date
         AND (last.id IS NULL OR target.start_date < last.start_date)
       ORDER BY a.program_id, first.start_date DESC`;
  }
}
