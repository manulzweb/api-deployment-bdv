import {
  AcademicStatus,
  CondonationPlanStatus,
  RiskLevel,
  RiskTrend,
} from '../enums/index.js';

/**
 * Spanish text of the codes stored in the database, for the institutional
 * workbooks (decision 37 of specs/decisions/spec-discrepancies.md). A code
 * missing here is shown as stored.
 */
export const SEX_LABELS: Readonly<Record<string, string>> = {
  FEMALE: 'Femenino',
  MALE: 'Masculino',
  OTHER: 'Otro',
  NOT_REPORTED: 'No reportado',
};

export const ACADEMIC_STATUS_LABELS: Readonly<Record<AcademicStatus, string>> =
  {
    [AcademicStatus.PASSED]: 'Aprobado',
    [AcademicStatus.FAILED]: 'Reprobado',
    [AcademicStatus.AT_RISK]: 'En riesgo',
  };

/** General trend of a self-report (section F8.3). */
export const SELF_REPORT_TREND_LABELS: Readonly<Record<string, string>> = {
  VERY_POSITIVE: 'Muy positiva',
  POSITIVE: 'Positiva',
  NEUTRAL: 'Neutral',
  ON_ALERT: 'En alerta',
};

export const PLAN_STATUS_LABELS: Readonly<
  Record<CondonationPlanStatus, string>
> = {
  [CondonationPlanStatus.DRAFT]: 'Borrador',
  [CondonationPlanStatus.IN_REVIEW]: 'En revisión',
  [CondonationPlanStatus.REJECTED]: 'Rechazado',
  [CondonationPlanStatus.RETURNED]: 'Devuelto al estudiante',
  [CondonationPlanStatus.CORRECTED]: 'Corregido por el estudiante',
  [CondonationPlanStatus.APPROVED]: 'Aprobado',
  [CondonationPlanStatus.IN_PROGRESS]: 'En ejecución',
  [CondonationPlanStatus.REPORT_SUBMITTED]: 'Informe enviado',
  [CondonationPlanStatus.COMPLETED]: 'Cumplido',
  [CondonationPlanStatus.PARTIAL]: 'Cumplido parcialmente',
  [CondonationPlanStatus.NOT_COMPLETED]: 'No cumplido',
  [CondonationPlanStatus.ANNULLED]: 'Anulado',
};

export const RISK_LEVEL_LABELS: Readonly<Record<RiskLevel, string>> = {
  [RiskLevel.NO_DATA]: 'Sin datos',
  [RiskLevel.MINIMAL]: 'Mínimo',
  [RiskLevel.LOW]: 'Bajo',
  [RiskLevel.MODERATE]: 'Moderado',
  [RiskLevel.HIGH]: 'Alto',
};

export const RISK_TREND_LABELS: Readonly<Record<RiskTrend, string>> = {
  [RiskTrend.IMPROVING]: 'Mejorando',
  [RiskTrend.STABLE]: 'Estable',
  [RiskTrend.WORSENING]: 'Empeorando',
};
