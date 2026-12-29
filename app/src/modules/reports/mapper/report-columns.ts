import { ReportType, WorkbookColumnType } from '../../../common/enums/index.js';
import type {
  WorkbookColumn,
  WorkbookFilter,
} from '../../../common/utils/institutional-workbook.js';
import {
  ACADEMIC_STATUS_LABELS,
  PLAN_STATUS_LABELS,
  RISK_LEVEL_LABELS,
  RISK_TREND_LABELS,
  SELF_REPORT_TREND_LABELS,
  SEX_LABELS,
} from '../../../common/utils/workbook-labels.js';
import {
  CUTOFF_COLUMNS,
  SELF_REPORT_NOT_SUBMITTED,
  SELF_REPORT_SUBMITTED,
  type ReportFilterNames,
  type ReportFilters,
} from '../reports.types.js';

const { TEXT, INTEGER, DECIMAL, PERCENT, DATE } = WorkbookColumnType;

/** Name of each report, in the title, the first sheet and the filters. */
export const REPORT_TITLES: Record<ReportType, string> = {
  [ReportType.COMPLIANCE]: 'Consolidado de cumplimiento',
  [ReportType.GRADES]: 'Notas',
  [ReportType.RISK]: 'Riesgo',
  [ReportType.CONDONATION_PLANS]: 'Planes de condonación',
};

const SELF_REPORT_STATUS_LABELS: Readonly<Record<string, string>> = {
  [SELF_REPORT_SUBMITTED]: 'Diligenciado',
  [SELF_REPORT_NOT_SUBMITTED]: 'No diligenció',
};

const BASE: WorkbookColumn[] = [
  { header: 'Nombre', type: TEXT, width: 32 },
  { header: 'Documento', type: TEXT, width: 16 },
  { header: 'IES', type: TEXT, width: 30 },
  { header: 'Programa', type: TEXT, width: 30 },
  { header: 'Convocatoria', type: INTEGER, width: 13 },
  { header: 'Sexo', type: TEXT, width: 13, labels: SEX_LABELS },
  { header: 'Periodo', type: TEXT, width: 11 },
];

const SEMESTER: WorkbookColumn = {
  header: 'Semestre',
  type: INTEGER,
  width: 10,
};
const FINAL_GRADE: WorkbookColumn = {
  header: 'Nota final',
  type: DECIMAL,
  width: 11,
};
const NORMALIZED_GRADE: WorkbookColumn = {
  header: 'Nota normalizada',
  type: DECIMAL,
  width: 13,
};
/** One column per cutoff, so the cutoffs of a student read in one row. */
const CUTOFFS: WorkbookColumn[] = Array.from(
  { length: CUTOFF_COLUMNS },
  (_, i) => ({ header: `Corte ${i + 1}`, type: DECIMAL, width: 9 }),
);
const ACADEMIC_STATUS: WorkbookColumn = {
  header: 'Estado académico',
  type: TEXT,
  width: 16,
  labels: ACADEMIC_STATUS_LABELS,
};
const ATTENDANCE: WorkbookColumn = {
  header: 'Asistencia',
  type: PERCENT,
  width: 12,
};

const PLAN: WorkbookColumn[] = [
  { header: 'Modalidad del plan', type: TEXT, width: 24 },
  {
    header: 'Estado del plan',
    type: TEXT,
    width: 20,
    labels: PLAN_STATUS_LABELS,
  },
  { header: 'Horas', type: DECIMAL, width: 9 },
  { header: 'Fecha de aprobación', type: DATE, width: 14 },
  { header: 'Evidencias', type: INTEGER, width: 11 },
  { header: 'Notas de revisión', type: TEXT, width: 40 },
];

const riskLevel = (header: string): WorkbookColumn => ({
  header,
  type: TEXT,
  width: 14,
  labels: RISK_LEVEL_LABELS,
});

/**
 * Columns of each report, in the order `reportQuery` returns them (section
 * 9.3 of the functional design and decisions of BDV-020).
 */
export const REPORT_COLUMNS: Record<ReportType, WorkbookColumn[]> = {
  [ReportType.COMPLIANCE]: [
    ...BASE,
    SEMESTER,
    FINAL_GRADE,
    NORMALIZED_GRADE,
    ACADEMIC_STATUS,
    ATTENDANCE,
    { header: 'Fecha de seguimiento', type: DATE, width: 14 },
    { header: 'Autorreportes', type: INTEGER, width: 13 },
    {
      header: 'Estado del autorreporte',
      type: TEXT,
      width: 16,
      labels: SELF_REPORT_STATUS_LABELS,
    },
    { header: 'Fechas de los autorreportes', type: TEXT, width: 34 },
    {
      header: 'Última tendencia',
      type: TEXT,
      width: 14,
      labels: SELF_REPORT_TREND_LABELS,
    },
    ...PLAN,
  ],
  [ReportType.GRADES]: [
    ...BASE,
    { header: 'Modelo de calificación', type: TEXT, width: 26 },
    SEMESTER,
    ...CUTOFFS,
    FINAL_GRADE,
    NORMALIZED_GRADE,
    ACADEMIC_STATUS,
    ATTENDANCE,
    { header: 'Fecha de actualización', type: DATE, width: 14 },
  ],
  [ReportType.RISK]: [
    ...BASE,
    SEMESTER,
    ...CUTOFFS,
    { header: 'Nota estimada', type: DECIMAL, width: 11 },
    FINAL_GRADE,
    { header: 'Cortes evaluados', type: PERCENT, width: 12 },
    { header: 'Materias perdidas', type: INTEGER, width: 11 },
    { header: 'Méritos', type: TEXT, width: 30 },
    ATTENDANCE,
    ACADEMIC_STATUS,
    riskLevel('Riesgo general'),
    {
      header: 'Tendencia',
      type: TEXT,
      width: 13,
      labels: RISK_TREND_LABELS,
    },
    riskLevel('Riesgo académico'),
    riskLevel('Riesgo de bienestar'),
    riskLevel('Riesgo de proyecto de vida'),
    riskLevel('Riesgo de condonación'),
    { header: 'Fecha de cálculo', type: DATE, width: 14 },
  ],
  [ReportType.CONDONATION_PLANS]: [
    ...BASE,
    { header: 'Versión del plan', type: INTEGER, width: 10 },
    { header: 'Año', type: INTEGER, width: 8 },
    { header: 'Fecha inicial', type: DATE, width: 14 },
    { header: 'Fecha final', type: DATE, width: 14 },
    ...PLAN,
  ],
};

/**
 * The filters of an export as the heading shows them, in Spanish and with
 * names instead of ids.
 */
export function reportFilterLabels(
  filters: ReportFilters,
  names: ReportFilterNames,
): WorkbookFilter[] {
  const entries: [string, string | number | null | undefined][] = [
    ['Periodo', filters.periodId && (names.period ?? filters.periodId)],
    ['IES', filters.iesId && (names.ies ?? filters.iesId)],
    ['Programa', filters.programId && (names.program ?? filters.programId)],
    [
      'Beneficiario',
      filters.beneficiaryId && (names.beneficiary ?? filters.beneficiaryId),
    ],
    ['Convocatoria', filters.cohortYear],
    ['Sexo', filters.sex && (SEX_LABELS[filters.sex] ?? filters.sex)],
    ['DATOS INCOMPLETOS, faltan', names.missingIes.join(', ')],
  ];
  return entries.flatMap(([label, value]) =>
    value === undefined || value === null || value === ''
      ? []
      : [{ label, value: String(value) }],
  );
}
