import { Injectable, Logger } from '@nestjs/common';
import { IesDataUnavailableException } from '../../../common/exceptions/ies-data-unavailable.exception.js';
import { ConsolidatedDataStatus } from '../../../common/ports/consolidated-data-status.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { ProgramBeneficiaryDao } from './program-beneficiary.dao.js';

/** Same rule as scripts/migrate-tenants.ts: the name goes into the SQL text. */
const TENANT_SCHEMA_NAME = /^ies_[a-z0-9_]{2,40}$/;

interface ProgramCount {
  programId: string;
  total: number;
}

/** Counts the rows of `<ies schema>.beneficiaries`, grouped by program. */
@Injectable()
export class PrismaProgramBeneficiaryDao extends ProgramBeneficiaryDao {
  private readonly logger = new Logger(PrismaProgramBeneficiaryDao.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dataStatus: ConsolidatedDataStatus,
  ) {
    super();
  }

  async countByProgram(iesIds?: string[]): Promise<Map<string, number>> {
    const unavailable = (await this.dataStatus.missingIes()).filter(
      (id) => !iesIds || iesIds.includes(id),
    );
    if (unavailable.length) {
      throw new IesDataUnavailableException(unavailable);
    }
    const schemas = await this.migratedSchemas(
      await this.tenantSchemas(iesIds),
    );
    if (!schemas.length) return new Map();

    // One statement for every IES instead of two queries per schema. Schema
    // names come from public.ies and match TENANT_SCHEMA_NAME.
    const counts = Prisma.join(
      schemas.map(
        (schema) =>
          Prisma.sql`SELECT program_id, count(*)::int AS total FROM ${Prisma.raw(`"${schema}".beneficiaries`)} GROUP BY program_id`,
      ),
      ' UNION ALL ',
    );
    const rows = await this.prisma.$queryRaw<ProgramCount[]>`
      SELECT program_id AS "programId", sum(total)::int AS "total"
      FROM (${counts}) AS per_schema
      GROUP BY program_id`;
    return new Map(rows.map(({ programId, total }) => [programId, total]));
  }

  /** The schemas whose beneficiaries table exists (the migration job may lag). */
  private async migratedSchemas(schemas: string[]): Promise<string[]> {
    if (!schemas.length) return [];
    const rows = await this.prisma.$queryRaw<{ schema: string }[]>`
      SELECT table_schema AS "schema" FROM information_schema.tables
      WHERE table_name = 'beneficiaries' AND table_schema = ANY(${schemas})`;
    return rows.map(({ schema }) => schema);
  }

  private async tenantSchemas(iesIds?: string[]): Promise<string[]> {
    const rows = await this.prisma.ies.findMany({
      where: { id: iesIds && { in: iesIds }, schemaName: { not: null } },
      select: { schemaName: true },
    });
    return rows
      .map(({ schemaName }) => schemaName ?? '')
      .filter((schema) => this.isValidSchemaName(schema));
  }

  /** An IES whose schema is not migrated yet has no beneficiaries. */
  private isValidSchemaName(schema: string): boolean {
    if (TENANT_SCHEMA_NAME.test(schema)) return true;
    // Never interpolated into SQL; the IES row needs fixing.
    this.logger.warn(`Ignoring the invalid IES schema name "${schema}".`);
    return false;
  }
}
