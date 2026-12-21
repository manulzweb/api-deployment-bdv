import { ReportType } from '../../../common/enums/index.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { ReportFilters } from '../reports.types.js';
const cuts = Prisma.join(
  Array.from(
    { length: 6 },
    (_, i) =>
      Prisma.sql`MAX(COALESCE(c.grade,c.cumulative_grade)) FILTER (WHERE m.position=${i + 1} AND c.status='SUBMITTED')::float8`,
  ),
);
const grades = Prisma.sql`t.semester,t.final_grade::float8,t.normalized_grade::float8,t.academic_status::text,
 t.attendance_pct::float8/100, to_char(t.updated_at AT TIME ZONE 'America/Bogota','YYYY-MM-DD')`;
const plan = Prisma.sql`p.modality,p.status::text,p.intensity_hours::float8,to_char(p.approved_at AT TIME ZONE 'America/Bogota','YYYY-MM-DD'),
 (SELECT COUNT(*)::int FROM public.v_evidences e WHERE e.ies_id=b.ies_id AND e.plan_id=p.id AND e.beneficiary_id=b.id),p.review_notes`;
const reports = Prisma.sql`(SELECT COUNT(*)::int FROM public.v_self_reports s WHERE s.ies_id=b.ies_id AND s.beneficiary_id=b.id AND s.period_id=a.id),
 (SELECT string_agg(to_char(s.submitted_at AT TIME ZONE 'America/Bogota','YYYY-MM-DD') || ' ' || COALESCE(s.trend::text,'-'), ', ' ORDER BY s.submitted_at) FROM public.v_self_reports s WHERE s.ies_id=b.ies_id AND s.beneficiary_id=b.id AND s.period_id=a.id)`;
const periodKeys = Prisma.sql`SELECT ies_id,beneficiary_id,period_id FROM public.v_tracking_records
 UNION SELECT ies_id,beneficiary_id,period_id FROM public.v_self_reports
 UNION SELECT ies_id,beneficiary_id,period_id FROM public.v_condonation_plans
 UNION SELECT ies_id,beneficiary_id,period_id FROM public.v_risk_assessments`;
/** Each result is an ordered JSON array, so column order survives PostgreSQL transport. */
export function reportQuery(f: ReportFilters) {
  const plans = f.reportType === ReportType.CONDONATION_PLANS;
  const compliance = f.reportType === ReportType.COMPLIANCE;
  const extra = plans
    ? Prisma.sql`p.id,p.year,to_char(p.start_date,'YYYY-MM-DD'),to_char(p.end_date,'YYYY-MM-DD'),p.objectives,${plan}`
    : compliance
      ? Prisma.sql`${grades},${reports},${plan}`
      : Prisma.sql`${grades},c.a1,c.a2,c.a3,c.a4,c.a5,c.a6,r.level::text,r.trend::text`;
  const period = f.periodId
    ? Prisma.sql`SELECT ${f.periodId}::text AS period_id`
    : Prisma.sql`SELECT k.period_id FROM (${periodKeys}) k WHERE k.ies_id=b.ies_id AND k.beneficiary_id=b.id`;
  const required = plans
    ? Prisma.sql`AND p.id IS NOT NULL`
    : f.reportType === ReportType.GRADES
      ? Prisma.sql`AND t.id IS NOT NULL`
      : Prisma.empty;
  return Prisma.sql`SELECT json_build_array(b.full_name,b.document_number,i.name,g.name,b.cohort_year,b.sex::text,a.code,${extra}) AS cells
 FROM public.v_beneficiaries b JOIN public.ies i ON i.id=b.ies_id
 JOIN public.programs g ON g.id=b.program_id AND g.ies_id=b.ies_id
 LEFT JOIN LATERAL (${period}) k ON true LEFT JOIN public.academic_periods a ON a.id=k.period_id
 LEFT JOIN public.v_tracking_records t ON t.ies_id=b.ies_id AND t.beneficiary_id=b.id AND t.period_id=a.id
 LEFT JOIN LATERAL (SELECT p.* FROM public.v_condonation_plans p WHERE p.ies_id=b.ies_id AND p.beneficiary_id=b.id AND p.period_id=a.id ORDER BY p.created_at DESC,p.id DESC LIMIT ${plans ? null : 1}::int) p ON true
 LEFT JOIN LATERAL (SELECT ${cuts} FROM public.v_cutoff_grades c JOIN public.grading_model_components m ON m.id=c.component_id WHERE c.ies_id=b.ies_id AND c.tracking_record_id=t.id) c(a1,a2,a3,a4,a5,a6) ON true
 LEFT JOIN LATERAL (SELECT level,trend FROM public.v_risk_assessments r WHERE r.ies_id=b.ies_id AND r.beneficiary_id=b.id AND r.period_id=a.id AND r.dimension='OVERALL' ORDER BY calculated_at DESC,id DESC LIMIT 1) r ON true
 WHERE (${f.iesId ?? null}::text IS NULL OR b.ies_id=${f.iesId ?? null})
 AND (${f.programId ?? null}::text IS NULL OR b.program_id=${f.programId ?? null})
 AND (${f.beneficiaryId ?? null}::text IS NULL OR b.id=${f.beneficiaryId ?? null})
 AND (${f.sex ?? null}::text IS NULL OR b.sex::text=${f.sex ?? null})
 AND (${f.cohortYear ?? null}::int IS NULL OR b.cohort_year=${f.cohortYear ?? null})
 ${required} ORDER BY b.ies_id,b.id,a.start_date,p.id`;
}
