import type { Transaction } from '../common/ports/transaction-runner.js';
import type { Prisma } from '../generated/prisma/client.js';

export interface PeriodState {
  /** `null` when the period does not exist. */
  status: string | null;
  closedForIes: boolean;
}

/**
 * Reads whether the period is open for the IES and holds the answer
 * (`FOR SHARE`) until `tx` ends: a closure waits for it, and one that finished
 * first is seen here. It works in public and in tenant transactions.
 *
 * Call it before locking anything else, always the period first and then its
 * configuration: closures take the period too, and one order cannot deadlock.
 */
export async function holdPeriod(
  { iesId, periodId }: { iesId: string; periodId: string },
  tx: Transaction,
): Promise<PeriodState> {
  const client = tx as Prisma.TransactionClient;
  const periods = await client.$queryRaw<{ status: string }[]>`
    SELECT status::text AS status FROM public.academic_periods
     WHERE id = ${periodId} FOR SHARE`;
  const configs = await client.$queryRaw<{ closed: boolean }[]>`
    SELECT closed FROM public.period_ies_configs
     WHERE period_id = ${periodId} AND ies_id = ${iesId} FOR SHARE`;
  return {
    status: periods[0]?.status ?? null,
    closedForIes: configs[0]?.closed === true,
  };
}
