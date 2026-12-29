import type { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { IesPromotionTarget } from './promotion-evaluation.dao.js';

const TENANT_SCHEMA_NAME = /^ies_[a-z0-9_]{2,40}$/;

/** The IES whose schema already has the table; one created later may not. */
export async function findTenantSchemasWithTable(
  prisma: PrismaService,
  tableName: 'promotion_evaluations' | 'promotion_exceptions',
  iesId?: string,
  // False to choose the IES of an operation: one that is unavailable stays in,
  // so the operation fails instead of silently covering fewer of them.
  { onlyReadable = true } = {},
): Promise<IesPromotionTarget[]> {
  const rows = await prisma.$queryRaw<IesPromotionTarget[]>(Prisma.sql`
    SELECT i.id,
           i.name,
           i.schema_name AS "schemaName"
      FROM public.ies i
      JOIN information_schema.tables t
        ON t.table_schema = i.schema_name
       AND t.table_name = ${tableName}
     WHERE i.schema_name IS NOT NULL
       -- The tables of an unavailable IES may be halfway through a migration.
       AND (i.schema_unavailable_since IS NULL
         OR (NOT ${onlyReadable} AND i.schema_provisioned_at IS NOT NULL))
       ${iesId !== undefined ? Prisma.sql`AND i.id = ${iesId}` : Prisma.empty}
     ORDER BY i.name ASC`);
  return rows.filter((row) => TENANT_SCHEMA_NAME.test(row.schemaName));
}
