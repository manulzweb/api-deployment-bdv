import type {
  AcademicPeriod,
  PeriodIesConfig,
} from '../academic-periods.types.js';

/** Deadline of an IES: its extension if it is later than the ordinary one. */
export function getEffectiveDeadline(
  { gradeDeadline }: AcademicPeriod,
  config: PeriodIesConfig | null,
): Date {
  const extension = config?.extendedDeadline;
  return extension && extension > gradeDeadline ? extension : gradeDeadline;
}
