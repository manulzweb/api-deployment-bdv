import { Injectable } from '@nestjs/common';
import { ConsolidatedDataStatus } from '../common/ports/consolidated-data-status.js';
import type { Transaction } from '../common/ports/transaction-runner.js';
import { PrismaService } from './prisma.service.js';
import { transactionClient } from './transaction-client.js';

/** How long the answer is reused: every read request asks for it. */
const STATUS_TTL_MS = 5000;

/**
 * IES with data that the consolidated views do not read, because their schema
 * is being migrated or failed to migrate (scripts/migrate-tenants.ts).
 */
export async function iesMissingFromViews(
  prisma: PrismaService,
  tx?: Transaction,
): Promise<string[]> {
  const rows = await transactionClient(prisma, tx).$queryRaw<
    { id: string }[]
  >`SELECT id FROM public.bdv_ies_missing_from_views() AS missing(id)
    ORDER BY id`;
  return rows.map(({ id }) => id);
}

@Injectable()
export class PrismaConsolidatedDataStatus extends ConsolidatedDataStatus {
  private missing: Promise<string[]> | undefined;
  private expiresAt = 0;

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  missingIes(): Promise<string[]> {
    if (!this.missing || Date.now() >= this.expiresAt) {
      const missing = iesMissingFromViews(this.prisma);
      this.missing = missing;
      this.expiresAt = Date.now() + STATUS_TTL_MS;
      // A failed read is not kept; whoever awaits it gets the error.
      missing.catch(() => {
        if (this.missing === missing) this.missing = undefined;
      });
    }
    return this.missing;
  }
}
