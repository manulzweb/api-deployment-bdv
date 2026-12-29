import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as TenantPrismaClient } from '../generated/prisma-tenant/client.js';
import { DatabasePool } from './database-pool.js';
import { IesDataUnavailableException } from '../common/exceptions/ies-data-unavailable.exception.js';
import { ConsolidatedDataStatus } from '../common/ports/consolidated-data-status.js';
import type { Transaction } from '../common/ports/transaction-runner.js';
import { PrismaService } from './prisma.service.js';
import { transactionClient } from './transaction-client.js';

export { TenantPrismaClient };

/**
 * Same rule as the CHECK constraint `ies_schema_name_check` and
 * scripts/migrate-tenants.ts. Checked again here because the name ends up in
 * the SQL that Prisma generates.
 */
const TENANT_SCHEMA_NAME = /^ies_[a-z0-9_]{2,40}$/;

/** Thrown when an IES does not exist or its schema has not been created yet. */
export class IesSchemaNotFoundError extends Error {
  constructor(
    readonly iesId: string,
    readonly problem: 'does not exist' | 'has no schema yet',
  ) {
    super(`IES ${iesId} ${problem}.`);
    this.name = IesSchemaNotFoundError.name;
  }
}

/**
 * Prisma clients of the IES schemas (prisma/tenant). The schema always comes
 * from public.ies, never from the request. There is one client per schema,
 * all on the shared {@link DatabasePool}; the number of IES bounds the cache.
 */
@Injectable()
export class TenantPrismaService implements OnModuleDestroy {
  private readonly clients = new Map<string, TenantPrismaClient>();
  /** iesId → schema_name; schema_name is set once, when the IES is created. */
  private readonly schemaByIes = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly pool: DatabasePool,
    private readonly dataStatus: ConsolidatedDataStatus,
  ) {}

  /** Client bound to the schema of the IES; throws {@link IesSchemaNotFoundError}. */
  async forIes(iesId: string): Promise<TenantPrismaClient> {
    // Its tables may be halfway through a migration.
    if ((await this.dataStatus.missingIes()).includes(iesId)) {
      throw new IesDataUnavailableException([iesId]);
    }
    // schema_name never changes once the schema exists: skip the lookup.
    const known = this.schemaByIes.get(iesId);
    const hit = known && this.clients.get(known);
    if (hit) return hit;

    const schemaName = await this.schemaOf(iesId);

    const cached = this.clients.get(schemaName);
    if (cached) {
      this.schemaByIes.set(iesId, schemaName);
      return cached;
    }
    // The API stores schema_name; the migration job creates the schema later
    // (ADR-004). Until it has every migration, tables or rules may be missing.
    if (!(await this.isProvisioned(schemaName))) {
      throw new IesSchemaNotFoundError(iesId, 'has no schema yet');
    }

    const client = this.clientForSchema(schemaName);
    this.schemaByIes.set(iesId, schemaName);
    return client;
  }

  /**
   * Checked name of the schema of the IES, for raw SQL that Prisma does not
   * qualify by itself (such as `SELECT ... FOR UPDATE`).
   */
  async schemaOf(iesId: string): Promise<string> {
    const known = this.schemaByIes.get(iesId);
    if (known) return known;

    const ies = await this.prisma.ies.findUnique({
      where: { id: iesId },
      select: { schemaName: true },
    });
    if (!ies) throw new IesSchemaNotFoundError(iesId, 'does not exist');
    if (!ies.schemaName) {
      throw new IesSchemaNotFoundError(iesId, 'has no schema yet');
    }
    if (!TENANT_SCHEMA_NAME.test(ies.schemaName)) {
      throw new Error(`IES ${iesId} has an invalid schema name.`);
    }

    return ies.schemaName;
  }

  /**
   * IES of a beneficiary, from public.beneficiary_index; null if unknown.
   * Inside a transaction pass `tx`: a second connection could wait for ever
   * when every one of the pool is held by a transaction asking for another.
   */
  async findIesIdOfBeneficiary(
    beneficiaryId: string,
    tx?: Transaction,
  ): Promise<string | null> {
    if (tx) {
      const rows = await transactionClient(this.prisma, tx).$queryRaw<
        { iesId: string }[]
      >`SELECT ies_id AS "iesId" FROM public.beneficiary_index
         WHERE beneficiary_id = ${beneficiaryId}`;
      return rows[0]?.iesId ?? null;
    }
    const entry = await this.prisma.beneficiaryIndex.findUnique({
      where: { beneficiaryId },
      select: { iesId: true },
    });
    return entry?.iesId ?? null;
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(
      [...this.clients.values()].map((client) => client.$disconnect()),
    );
  }

  /** True once the migration job has applied every migration to the schema. */
  private async isProvisioned(schemaName: string): Promise<boolean> {
    const ies = await this.prisma.ies.findUnique({
      where: { schemaName },
      select: { schemaProvisionedAt: true },
    });
    return Boolean(ies?.schemaProvisionedAt);
  }

  // No await between the lookup and the insert, so concurrent first calls
  // for the same schema share one client.
  private clientForSchema(schema: string): TenantPrismaClient {
    const cached = this.clients.get(schema);
    if (cached) return cached;

    const client = new TenantPrismaClient({
      adapter: new PrismaPg(this.pool, { schema }),
    });
    this.clients.set(schema, client);
    return client;
  }
}
