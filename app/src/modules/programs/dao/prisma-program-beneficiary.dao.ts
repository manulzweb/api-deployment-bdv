import { Injectable, Logger } from '@nestjs/common';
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

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async countByProgram(iesIds?: string[]): Promise<Map<string, number>> {
    const schemas = await this.tenantSchemas(iesIds);
    const perSchema = await Promise.all(
      schemas.map((schema) => this.countInSchema(schema)),
    );

    return new Map(
      perSchema.flat().map(({ programId, total }) => [programId, total]),
    );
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
  private async countInSchema(schema: string): Promise<ProgramCount[]> {
    const table = `"${schema}".beneficiaries`;
    const [found] = await this.prisma.$queryRaw<{ exists: boolean }[]>`
      SELECT to_regclass(${table}) IS NOT NULL AS "exists"`;
    if (!found?.exists) return [];

    return this.prisma.$queryRaw<ProgramCount[]>`
      SELECT program_id AS "programId", count(*)::int AS "total"
      FROM ${Prisma.raw(table)}
      GROUP BY program_id`;
  }

  private isValidSchemaName(schema: string): boolean {
    if (TENANT_SCHEMA_NAME.test(schema)) return true;
    // Never interpolated into SQL; the IES row needs fixing.
    this.logger.warn(`Ignoring the invalid IES schema name "${schema}".`);
    return false;
  }
}
