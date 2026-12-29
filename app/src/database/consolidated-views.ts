import { ConflictException, Injectable } from '@nestjs/common';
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

/**
 * IES that already worked and cannot be read completely now. One that is still
 * being provisioned for the first time holds no data, so it is not listed.
 */
async function unavailableIes(prisma: PrismaService): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM public.ies
     WHERE schema_provisioned_at IS NOT NULL
       AND (schema_unavailable_since IS NOT NULL
            OR id IN (SELECT public.bdv_ies_missing_from_views()))
     ORDER BY id`;
  return rows.map(({ id }) => id);
}

/** Stops a write that would pass over the IES that are left out. */
export function assertDataIsAvailable(missingIesIds: string[]): void {
  if (missingIesIds.length) {
    throw new ConflictException(
      `The data of these IES is temporarily unavailable: ${missingIesIds.join(', ')}. Try again later.`,
    );
  }
}

@Injectable()
export class PrismaConsolidatedDataStatus extends ConsolidatedDataStatus {
  private missing: Promise<string[]> | undefined;
  private expiresAt = 0;

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  missingIes({ fresh = false } = {}): Promise<string[]> {
    if (fresh || !this.missing || Date.now() >= this.expiresAt) {
      const missing = unavailableIes(this.prisma);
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
