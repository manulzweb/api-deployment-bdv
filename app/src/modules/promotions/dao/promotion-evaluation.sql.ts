import { Prisma } from '../../../generated/prisma/client.js';
import type {
  IesPromotionTarget,
  PromotionEvaluationFilter,
} from './promotion-evaluation.dao.js';

/** The evaluations of every IES schema, as one table expression. */
export function buildEvaluationUnionSql(
  targets: IesPromotionTarget[],
): Prisma.Sql {
  const branches = targets.map((target) => {
    const schema = Prisma.raw(`"${target.schemaName}"`);
    return Prisma.sql`
      SELECT ${target.id}::text AS ies_id,
             ${target.name}::text AS ies_name,
             pe.id,
             pe.beneficiary_id,
             pe.period_id,
             pe.tracking_record_id,
             pe.current_semester,
             pe.program_duration_semesters,
             pe.computed_classification::text AS computed_classification,
             pe.effective_classification::text AS effective_classification,
             pe.evaluated_rules,
             pe.manual_adjustment_reason,
             pe.adjusted_by_id,
             pe.adjusted_at,
             pe.evaluated_at,
             pe.updated_at,
             b.full_name AS beneficiary_name,
             b.document_number,
             b.status::text AS beneficiary_status,
             b.program_id,
             p.name AS program_name,
             ap.code AS period_code,
             ap.start_date AS period_start_date,
             tr.status::text AS tracking_status,
             tr.final_grade,
             tr.normalized_grade,
             tr.academic_status::text AS academic_status,
             tr.failed_subjects,
             tr.attendance_pct,
             er.passed AS english_passed,
             EXISTS (
               SELECT 1
                 FROM ${schema}."self_reports" sr
                WHERE sr.beneficiary_id = pe.beneficiary_id
                  AND sr.period_id = pe.period_id
             ) AS self_report_submitted,
             ua.name AS adjusted_by_name,
             px.id AS exception_id,
             px.status::text AS exception_status,
             px.reason AS exception_reason,
             px.requested_by_id AS exception_requested_by_id,
             px.requested_at AS exception_requested_at,
             px.reviewed_by_id AS exception_reviewed_by_id,
             px.reviewed_at AS exception_reviewed_at,
             px.review_comment AS exception_review_comment,
             pr.id AS promotion_id,
             pr.result::text AS promotion_result,
             pr.previous_semester AS promotion_previous_semester,
             pr.new_semester AS promotion_new_semester,
             pr.notes AS promotion_notes,
             pr.registered_by_id AS promotion_registered_by_id,
             pr.approved_by_id AS promotion_approved_by_id,
             pr.created_at AS promotion_created_at
        FROM ${schema}."promotion_evaluations" pe
        JOIN ${schema}."beneficiaries" b ON b.id = pe.beneficiary_id
        JOIN public.academic_periods ap ON ap.id = pe.period_id
        JOIN public.programs p ON p.id = b.program_id
        LEFT JOIN ${schema}."tracking_records" tr ON tr.id = pe.tracking_record_id
        LEFT JOIN ${schema}."english_records" er ON er.tracking_record_id = tr.id
        LEFT JOIN public."user" ua ON ua.id = pe.adjusted_by_id
        LEFT JOIN ${schema}."promotion_exceptions" px ON px.evaluation_id = pe.id
        LEFT JOIN ${schema}."promotions" pr
          ON pr.beneficiary_id = pe.beneficiary_id
         AND pr.period_id = pe.period_id`;
  });
  return Prisma.join(branches, ' UNION ALL ');
}

export function buildEvaluationWhere(
  filter: PromotionEvaluationFilter,
): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (filter.iesId !== undefined) {
    conditions.push(Prisma.sql`eval.ies_id = ${filter.iesId}`);
  }
  if (filter.periodId !== undefined) {
    conditions.push(Prisma.sql`eval.period_id = ${filter.periodId}`);
  }
  if (filter.programId !== undefined) {
    conditions.push(Prisma.sql`eval.program_id = ${filter.programId}`);
  }
  if (filter.beneficiaryId !== undefined) {
    conditions.push(Prisma.sql`eval.beneficiary_id = ${filter.beneficiaryId}`);
  }
  if (filter.classification !== undefined) {
    conditions.push(
      Prisma.sql`eval.effective_classification = ${filter.classification}`,
    );
  }
  if (filter.exceptionStatus !== undefined) {
    conditions.push(
      Prisma.sql`eval.exception_status = ${filter.exceptionStatus}`,
    );
  }
  if (filter.pendingExecutionOnly === true) {
    conditions.push(Prisma.sql`eval.promotion_id IS NULL`);
  }
  if (filter.search !== undefined) {
    const pattern = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
    conditions.push(
      Prisma.sql`(eval.beneficiary_name ILIKE ${pattern} OR eval.document_number ILIKE ${pattern})`,
    );
  }
  return conditions.length > 0
    ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : Prisma.sql``;
}
