import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../../common/utils/error-details.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  REPORT_READ_BATCH_SIZE,
  REPORT_TRANSACTION_TIMEOUT_MS,
} from '../../../config/report-exports.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { ReportFilterNames, ReportFilters } from '../reports.types.js';
import { ReportDataDao } from './report-data.dao.js';
import { reportQuery } from './report-query.js';

@Injectable()
export class PrismaReportDataDao extends ReportDataDao {
  private readonly logger = new Logger(PrismaReportDataDao.name);

  constructor(private readonly db: PrismaService) {
    super();
  }

  async referencesExist(filters: ReportFilters): Promise<boolean> {
    const checks: Promise<number>[] = [];
    if (filters.periodId) {
      checks.push(
        this.db.academicPeriod.count({ where: { id: filters.periodId } }),
      );
    }
    if (filters.iesId) {
      checks.push(this.db.ies.count({ where: { id: filters.iesId } }));
    }
    if (filters.programId) {
      checks.push(
        this.db.program.count({
          where: { id: filters.programId, iesId: filters.iesId },
        }),
      );
    }
    if (filters.beneficiaryId) {
      checks.push(
        this.db.beneficiaryIndex.count({
          where: { beneficiaryId: filters.beneficiaryId, iesId: filters.iesId },
        }),
      );
    }
    const counts = await Promise.all(checks);
    return counts.every((count) => count > 0);
  }

  runInSnapshot<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.$transaction(
      async (tx) => {
        await this.holdViews(tx);
        return work(tx);
      },
      {
        timeout: REPORT_TRANSACTION_TIMEOUT_MS,
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      },
    );
  }

  /**
   * Keeps the consolidated views from being rebuilt while the report reads.
   * It must come before the first query: the snapshot does not cover the
   * definition of a view, so an IES taken out later would go unannounced.
   */
  private async holdViews(tx: Prisma.TransactionClient): Promise<void> {
    await tx.$executeRaw`SAVEPOINT hold_views`;
    try {
      // One view is enough: a rebuild drops it first, with all the others.
      await tx.$executeRaw`LOCK TABLE public.v_beneficiaries IN ACCESS SHARE MODE`;
    } catch (error) {
      // There are no views while every IES is left out; nothing to hold.
      this.logger.warn(`Report without views: ${describeError(error)}`);
      await tx.$executeRaw`ROLLBACK TO SAVEPOINT hold_views`;
    }
  }

  async filterNames(
    filters: ReportFilters,
    tx: Transaction,
  ): Promise<ReportFilterNames> {
    const iesId = filters.iesId ?? null;
    const [names] = await transactionClient(this.db, tx).$queryRaw<
      ReportFilterNames[]
    >(Prisma.sql`SELECT
 (SELECT code FROM public.academic_periods WHERE id=${filters.periodId ?? null}) AS period,
 (SELECT name FROM public.ies WHERE id=${iesId}) AS ies,
 (SELECT name FROM public.programs WHERE id=${filters.programId ?? null}
   AND (${iesId}::text IS NULL OR ies_id=${iesId}) LIMIT 1) AS program,
 (SELECT full_name || ' (' || document_number || ')' FROM public.v_beneficiaries
   WHERE id=${filters.beneficiaryId ?? null} AND (${iesId}::text IS NULL OR ies_id=${iesId}) LIMIT 1) AS beneficiary,
 ARRAY(SELECT i.name FROM public.bdv_ies_missing_from_views() AS missing(id)
   JOIN public.ies i ON i.id=missing.id
   WHERE i.schema_provisioned_at IS NOT NULL
     AND (${iesId}::text IS NULL OR i.id=${iesId}) ORDER BY i.name) AS "missingIes"`);
    return (
      names ?? {
        period: null,
        ies: null,
        program: null,
        beneficiary: null,
        missingIes: [],
      }
    );
  }

  async readRows(
    filters: ReportFilters,
    tx: Transaction,
    onBatch: (rows: unknown[][]) => void,
  ): Promise<void> {
    const client = transactionClient(this.db, tx);
    // A server-side cursor keeps one batch in memory, whatever the report size.
    await client.$executeRaw(
      Prisma.sql`DECLARE report_rows NO SCROLL CURSOR FOR ${reportQuery(filters)}`,
    );
    for (;;) {
      const batch = await client.$queryRaw<{ cells: unknown[] }[]>(
        Prisma.sql`FETCH FORWARD ${Prisma.raw(String(REPORT_READ_BATCH_SIZE))} FROM report_rows`,
      );
      onBatch(batch.map(({ cells }) => cells));
      if (batch.length < REPORT_READ_BATCH_SIZE) return;
    }
  }
}
