import type {
  AcademicPeriod,
  PeriodIesConfig,
} from '../academic-periods.types.js';

/** Deadline of an IES: its extension if it is later than the ordinary one. */
export function getEffectiveDeadline(
  { fechaCierre }: AcademicPeriod,
  config: PeriodIesConfig | null,
): Date {
  const extension = config?.fechaLimiteExtendida;
  return extension && extension > fechaCierre ? extension : fechaCierre;
}
