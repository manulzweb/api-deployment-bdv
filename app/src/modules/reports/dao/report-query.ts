import { ReportType } from '../../../common/enums/index.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { ReportFilters } from '../reports.types.js';
import {
  CUTOFF_COLUMNS,
  SELF_REPORT_NOT_SUBMITTED,
  SELF_REPORT_SUBMITTED,
} from '../reports.types.js';

/** A timestamp as the day Colombia sees, as `YYYY-MM-DD`; not for DATE columns. */
const localDate = (column: Prisma.Sql) =>
  Prisma.sql`to_char(${column} AT TIME ZONE 'America/Bogota','YYYY-MM-DD')`;

const base = Prisma.sql`b.full_name,b.document_number,i.name,g.name,b.cohort_year,b.sex::text,a.code`;

/** Grade of each cutoff submitted, by its position in the grading model. */
const cutoffs = Prisma.join(
  Array.from(
    { length: CUTOFF_COLUMNS },
    (_, i) =>
      Prisma.sql`MAX(COALESCE(c.grade,c.cumulative_grade)) FILTER (WHERE m.position=${i + 1} AND c.status='SUBMITTED')::float8`,
  ),
);

const planColumns = Prisma.sql`p.modality,p.status::text,p.intensity_hours::float8,${localDate(Prisma.sql`p.approved_at`)},
 (SELECT COUNT(*)::int FROM public.v_evidences e WHERE e.ies_id=b.ies_id AND e.plan_id=p.id AND e.beneficiary_id=b.id),p.review_notes`;

/** Columns after the base ones, in the order of REPORT_COLUMNS. */
const COLUMNS: Record<ReportType, Prisma.Sql> = {
  [ReportType.COMPLIANCE]: Prisma.sql`t.semester,t.final_grade::float8,t.normalized_grade::float8,t.academic_status::text,t.attendance_pct::float8/100,
 ${localDate(Prisma.sql`t.updated_at`)},s.total,
 CASE WHEN s.total>0 THEN ${SELF_REPORT_SUBMITTED} ELSE ${SELF_REPORT_NOT_SUBMITTED} END,
 s.dates,s.last_trend,${planColumns}`,
  [ReportType.GRADES]: Prisma.sql`gm.name || ' v' || gv.version,t.semester,c.a1,c.a2,c.a3,c.a4,c.a5,c.a6,
 t.final_grade::float8,t.normalized_grade::float8,t.academic_status::text,t.attendance_pct::float8/100,${localDate(Prisma.sql`t.updated_at`)}`,
  [ReportType.RISK]: Prisma.sql`t.semester,c.a1,c.a2,c.a3,c.a4,c.a5,c.a6,t.estimated_grade::float8,t.final_grade::float8,e.evaluated,t.failed_subjects,t.merits,
 t.attendance_pct::float8/100,t.academic_status::text,r.overall,r.trend,r.academic,r.wellbeing,r.life_project,r.condonation,
 ${localDate(Prisma.sql`r.calculated_at`)}`,
  // start_date and end_date are DATE columns: no time zone to convert.
  [ReportType.CONDONATION_PLANS]: Prisma.sql`p.version,p.year,to_char(p.start_date,'YYYY-MM-DD'),
 to_char(p.end_date,'YYYY-MM-DD'),${planColumns}`,
};

/** The grades of the cutoffs of a record, in one row (c.a1 to c.a6). */
const cutoffJoin = Prisma.sql`
 LEFT JOIN LATERAL (SELECT ${cutoffs} FROM public.v_cutoff_grades c JOIN public.grading_model_components m ON m.id=c.component_id
  WHERE c.ies_id=b.ies_id AND c.tracking_record_id=t.id) c(a1,a2,a3,a4,a5,a6) ON true`;

/** Data that only one kind of report reads. */
const JOINS: Record<ReportType, Prisma.Sql> = {
  [ReportType.COMPLIANCE]: Prisma.sql`
 LEFT JOIN LATERAL (SELECT COUNT(*)::int AS total,
  string_agg(to_char(s.submitted_at AT TIME ZONE 'America/Bogota','DD/MM/YYYY'),', ' ORDER BY s.submitted_at) AS dates,
  (array_agg(s.trend::text ORDER BY s.submitted_at DESC))[1] AS last_trend
  FROM public.v_self_reports s WHERE s.ies_id=b.ies_id AND s.beneficiary_id=b.id AND s.period_id=a.id) s ON true`,
  [ReportType.GRADES]: Prisma.sql`
 LEFT JOIN public.grading_model_versions gv ON gv.id=t.version_id
 LEFT JOIN public.grading_models gm ON gm.id=gv.grading_model_id
 ${cutoffJoin}`,
  // Share of the grade already evaluated: by weight, or by count when the
  // model gives no weights.
  [ReportType.RISK]: Prisma.sql`
 ${cutoffJoin}
 LEFT JOIN LATERAL (SELECT COALESCE(
   SUM(m.weight_pct) FILTER (WHERE x.graded)/NULLIF(SUM(m.weight_pct),0),
   COUNT(*) FILTER (WHERE x.graded)::numeric/NULLIF(COUNT(*),0))::float8 AS evaluated
  FROM public.grading_model_components m
  LEFT JOIN LATERAL (SELECT true AS graded FROM public.v_cutoff_grades c WHERE c.ies_id=b.ies_id AND c.tracking_record_id=t.id
   AND c.component_id=m.id AND c.status='SUBMITTED' AND NOT c.not_graded LIMIT 1) x ON true
  WHERE m.version_id=t.version_id) e ON true
 LEFT JOIN LATERAL (SELECT MAX(level) FILTER (WHERE dimension='OVERALL') AS overall,
   MAX(trend) FILTER (WHERE dimension='OVERALL') AS trend,
   MAX(calculated_at) AS calculated_at,
   MAX(level) FILTER (WHERE dimension='ACADEMIC') AS academic,
   MAX(level) FILTER (WHERE dimension='WELLBEING') AS wellbeing,
   MAX(level) FILTER (WHERE dimension='LIFE_PROJECT') AS life_project,
   MAX(level) FILTER (WHERE dimension='CONDONATION') AS condonation
  FROM (SELECT DISTINCT ON (r.dimension) r.dimension,r.level::text AS level,r.trend::text AS trend,r.calculated_at
   FROM public.v_risk_assessments r WHERE r.ies_id=b.ies_id AND r.beneficiary_id=b.id AND r.period_id=a.id
   ORDER BY r.dimension,r.calculated_at DESC,r.id DESC) latest) r ON true`,
  [ReportType.CONDONATION_PLANS]: Prisma.empty,
};

const periodKeys = Prisma.sql`SELECT ies_id,beneficiary_id,period_id FROM public.v_tracking_records
 UNION SELECT ies_id,beneficiary_id,period_id FROM public.v_self_reports
 UNION SELECT ies_id,beneficiary_id,period_id FROM public.v_condonation_plans
 UNION SELECT ies_id,beneficiary_id,period_id FROM public.v_risk_assessments`;

/**
 * One row per student and period (per plan in CONDONATION_PLANS). Each
 * result is an ordered JSON array, so column order survives PostgreSQL
 * transport.
 */
export function reportQuery(f: ReportFilters) {
  const plans = f.reportType === ReportType.CONDONATION_PLANS;
  const period = f.periodId
    ? Prisma.sql`SELECT ${f.periodId}::text AS period_id`
    : Prisma.sql`SELECT k.period_id FROM (${periodKeys}) k WHERE k.ies_id=b.ies_id AND k.beneficiary_id=b.id`;
  const required = plans
    ? Prisma.sql`AND p.id IS NOT NULL`
    : f.reportType === ReportType.GRADES
      ? Prisma.sql`AND t.id IS NOT NULL`
      : Prisma.empty;
  return Prisma.sql`SELECT json_build_array(${base},${COLUMNS[f.reportType]}) AS cells
 FROM public.v_beneficiaries b JOIN public.ies i ON i.id=b.ies_id
 JOIN public.programs g ON g.id=b.program_id AND g.ies_id=b.ies_id
 LEFT JOIN LATERAL (${period}) k ON true LEFT JOIN public.academic_periods a ON a.id=k.period_id
 LEFT JOIN public.v_tracking_records t ON t.ies_id=b.ies_id AND t.beneficiary_id=b.id AND t.period_id=a.id
 LEFT JOIN LATERAL (SELECT p.* FROM public.v_condonation_plans p WHERE p.ies_id=b.ies_id AND p.beneficiary_id=b.id AND p.period_id=a.id ORDER BY p.created_at DESC,p.id DESC LIMIT ${plans ? null : 1}::int) p ON true
 ${JOINS[f.reportType]}
 WHERE (${f.iesId ?? null}::text IS NULL OR b.ies_id=${f.iesId ?? null})
 AND (${f.programId ?? null}::text IS NULL OR b.program_id=${f.programId ?? null})
 AND (${f.beneficiaryId ?? null}::text IS NULL OR b.id=${f.beneficiaryId ?? null})
 AND (${f.sex ?? null}::text IS NULL OR b.sex::text=${f.sex ?? null})
 AND (${f.cohortYear ?? null}::int IS NULL OR b.cohort_year=${f.cohortYear ?? null})
 ${required} ORDER BY b.ies_id,b.id,a.start_date,p.id`;
}
