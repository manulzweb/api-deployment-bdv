import { Prisma } from '../../../generated/prisma/client.js';
import type { IesPromotionTarget } from './promotion-evaluation.dao.js';
import type { PromotionExceptionFilter } from './promotion-exception.dao.js';

/** The exception requests of every IES schema, as one table expression. */
export function buildExceptionUnionSql(
  targets: IesPromotionTarget[],
): Prisma.Sql {
  const branches = targets.map((target) => {
    const schema = Prisma.raw(`"${target.schemaName}"`);
    return Prisma.sql`
      SELECT ${target.id}::text AS ies_id,
             ${target.name}::text AS ies_name,
             px.id,
             px.evaluation_id,
             px.beneficiary_id,
             px.period_id,
             px.reason,
             px.status::text AS status,
             px.requested_by_id,
             px.requested_at,
             px.reviewed_by_id,
             px.reviewed_at,
             px.review_comment,
             px.created_at,
             px.updated_at,
             b.full_name AS beneficiary_name,
             b.document_number,
             b.program_id,
             p.name AS program_name,
             ap.code AS period_code,
             pe.current_semester,
             pe.program_duration_semesters,
             pe.computed_classification::text AS computed_classification,
             pe.effective_classification::text AS effective_classification,
             ur.name AS requested_by_name,
             uv.name AS reviewed_by_name
        FROM ${schema}."promotion_exceptions" px
        JOIN ${schema}."promotion_evaluations" pe ON pe.id = px.evaluation_id
        JOIN ${schema}."beneficiaries" b ON b.id = px.beneficiary_id
        JOIN public.academic_periods ap ON ap.id = px.period_id
        JOIN public.programs p ON p.id = b.program_id
        LEFT JOIN public."user" ur ON ur.id = px.requested_by_id
        LEFT JOIN public."user" uv ON uv.id = px.reviewed_by_id`;
  });
  return Prisma.join(branches, ' UNION ALL ');
}

export function buildExceptionWhere(
  filter: PromotionExceptionFilter,
): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (filter.iesId !== undefined) {
    conditions.push(Prisma.sql`exc.ies_id = ${filter.iesId}`);
  }
  if (filter.periodId !== undefined) {
    conditions.push(Prisma.sql`exc.period_id = ${filter.periodId}`);
  }
  if (filter.beneficiaryId !== undefined) {
    conditions.push(Prisma.sql`exc.beneficiary_id = ${filter.beneficiaryId}`);
  }
  if (filter.status !== undefined) {
    conditions.push(Prisma.sql`exc.status = ${filter.status}`);
  }
  if (filter.search !== undefined) {
    const pattern = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
    conditions.push(
      Prisma.sql`(exc.beneficiary_name ILIKE ${pattern} OR exc.document_number ILIKE ${pattern})`,
    );
  }
  return conditions.length > 0
    ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : Prisma.sql``;
}
