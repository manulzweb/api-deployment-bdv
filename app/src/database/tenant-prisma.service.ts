import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaClient as TenantPrismaClient } from '../generated/prisma-tenant/client.js';
import { DatabasePool } from './database-pool.js';
import { PrismaService } from './prisma.service.js';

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
  ) {}

  /** Client bound to the schema of the IES; throws {@link IesSchemaNotFoundError}. */
  async forIes(iesId: string): Promise<TenantPrismaClient> {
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
    // (ADR-004). Until its first migration finishes, the tables may be missing.
    if (!(await this.isMigrated(schemaName))) {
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

  /** IES of a beneficiary, from public.beneficiary_index; null if unknown. */
  async findIesIdOfBeneficiary(beneficiaryId: string): Promise<string | null> {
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

  /** True once the migration job has finished the first migration of the schema. */
  private async isMigrated(schema: string): Promise<boolean> {
    // The name already matched TENANT_SCHEMA_NAME, so it is safe as an identifier.
    const table = `"${schema}"._prisma_migrations`;
    const [created] = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT to_regclass(${table}) IS NOT NULL AS found`;
    if (created?.found !== true) return false;

    const [finished] = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM ${Prisma.raw(table)} WHERE finished_at IS NOT NULL
      ) AS found`;
    return finished?.found === true;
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
