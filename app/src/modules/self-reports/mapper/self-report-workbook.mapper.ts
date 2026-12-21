import { WorkbookColumnType } from '../../../common/enums/index.js';
import {
  institutionalWorkbook,
  type WorkbookColumn,
  type WorkbookFilter,
} from '../../../common/utils/institutional-workbook.js';
import { SELF_REPORT_TREND_LABELS } from '../../../common/utils/workbook-labels.js';
import type { SelfReportExportQueryDto } from '../dto/self-report-query.dto.js';
import type {
  SelfReportAnswer,
  SelfReportForm,
  SelfReportFormQuestion,
  SelfReportSummary,
} from '../self-reports.types.js';

/** Name of the downloaded file. */
export const SELF_REPORT_EXPORT_FILE_NAME = 'self-reports.xlsx';

const TITLE = 'Autorreportes';
const QUESTION_WIDTH = 30;

/**
 * Columns of section 9.3 of the functional design (date, student, trend,
 * university, program) plus the document. The DETAILED export adds the
 * version answered and one column per question.
 */
const SUMMARY_COLUMNS: WorkbookColumn[] = [
  { header: 'Fecha de envío', type: WorkbookColumnType.DATE_TIME, width: 17 },
  { header: 'Estudiante', type: WorkbookColumnType.TEXT, width: 32 },
  { header: 'Documento', type: WorkbookColumnType.TEXT, width: 16 },
  {
    header: 'Tendencia',
    type: WorkbookColumnType.TEXT,
    width: 14,
    labels: SELF_REPORT_TREND_LABELS,
  },
  { header: 'IES', type: WorkbookColumnType.TEXT, width: 30 },
  { header: 'Programa', type: WorkbookColumnType.TEXT, width: 30 },
];

const FORMAT_LABELS: Record<SelfReportExportQueryDto['format'], string> = {
  SUMMARY: 'Resumen',
  DETAILED: 'Detallado',
};

/** Days of the date filters, as Colombia sees them. */
const COLOMBIA_DATE = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Bogota',
  dateStyle: 'short',
});

/** What the workbook is built from (see `SelfReportExport`). */
export interface SelfReportWorkbookInput {
  format: 'SUMMARY' | 'DETAILED';
  rows: SelfReportSummary[];
  answers: Map<string, SelfReportAnswer[]>;
  forms: Map<string, SelfReportForm>;
}

/** What the heading shows: the filters asked for and who asked. */
export interface SelfReportWorkbookHeading {
  filters: SelfReportExportQueryDto;
  requester: string;
  generatedAt: Date;
}

/**
 * One column of the DETAILED export: a question as one or more versions
 * published it. Versions with the same text and options share the column;
 * when the question changed, each variant gets its own column, named after
 * its versions, so no answer is shown under the text of another version.
 */
interface QuestionColumn {
  question: SelfReportFormQuestion;
  formIds: Set<string>;
  versions: number[];
}

/** Maps the rows of the export to the institutional workbook. */
export const SelfReportWorkbookMapper = {
  /**
   * One row per self-report, in the order given, under the institutional
   * heading (logo, title, filters, date and requester). The date is shown
   * in Colombia and the trend in Spanish; an IES or program that no longer
   * exists leaves its cell empty. In the DETAILED format each question gets
   * a column (in the order of the bank): the label of the option chosen or
   * the text written, read from the version the student answered, and empty
   * when not asked or not answered.
   */
  toWorkbook(
    input: SelfReportWorkbookInput,
    heading: SelfReportWorkbookHeading,
  ): Uint8Array {
    const questions =
      input.format === 'DETAILED' ? columnsOf([...input.forms.values()]) : [];
    const book = institutionalWorkbook(
      {
        title: TITLE,
        filters: filtersOf(heading.filters, input.rows),
        requester: heading.requester,
        generatedAt: heading.generatedAt,
      },
      [...SUMMARY_COLUMNS, ...detailColumns(input.format, questions)],
    );
    for (const row of input.rows) {
      book.add([...summaryCells(row), ...detailCells(input, row, questions)]);
    }
    return book.finish().bytes;
  },
};

/** The filters in Spanish; the IES and program by name when a row has it. */
function filtersOf(
  filters: SelfReportExportQueryDto,
  rows: SelfReportSummary[],
): WorkbookFilter[] {
  const iesName = rows.find(({ iesId }) => iesId === filters.iesId)?.iesName;
  const programName = rows.find(
    ({ programId }) => programId === filters.programId,
  )?.programName;
  const entries: [string, string | undefined][] = [
    ['Desde', filters.dateFrom && COLOMBIA_DATE.format(filters.dateFrom)],
    ['Hasta', filters.dateTo && COLOMBIA_DATE.format(filters.dateTo)],
    ['Documento', filters.documentNumber],
    ['IES', filters.iesId && (iesName ?? filters.iesId)],
    ['Programa', filters.programId && (programName ?? filters.programId)],
    ['Formato', FORMAT_LABELS[filters.format]],
  ];
  return entries.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

function summaryCells(row: SelfReportSummary): unknown[] {
  return [
    row.submittedAt,
    row.fullName,
    row.documentNumber,
    row.trend,
    row.iesName,
    row.programName,
  ];
}

function detailColumns(
  format: SelfReportWorkbookInput['format'],
  columns: QuestionColumn[],
): WorkbookColumn[] {
  if (format === 'SUMMARY') return [];
  return [
    {
      header: 'Versión del formulario',
      type: WorkbookColumnType.INTEGER,
      width: 12,
    },
    ...columns.map((column): WorkbookColumn => ({
      header: columnTitle(column, columns),
      type: WorkbookColumnType.TEXT,
      width: QUESTION_WIDTH,
    })),
  ];
}

/** `Q01. Text`, plus its versions when the question changed between them. */
function columnTitle(
  column: QuestionColumn,
  columns: QuestionColumn[],
): string {
  const { code, text, id } = column.question;
  const variants = columns.filter(({ question }) => question.id === id);
  if (variants.length === 1) return `${code}. ${text}`;
  return `${code}. ${text} (v${column.versions.join(', v')})`;
}

function detailCells(
  input: SelfReportWorkbookInput,
  row: SelfReportSummary,
  columns: QuestionColumn[],
): unknown[] {
  if (input.format === 'SUMMARY') return [];
  const form = input.forms.get(row.formId);
  const answers = new Map(
    (input.answers.get(row.id) ?? []).map((answer) => [
      answer.questionId,
      answer,
    ]),
  );
  return [
    form?.version ?? null,
    ...columns.map((column) =>
      column.formIds.has(row.formId)
        ? answerCell(questionOf(form, column), answers.get(column.question.id))
        : '',
    ),
  ];
}

/** The question exactly as the version the student answered has it. */
function questionOf(
  form: SelfReportForm | undefined,
  column: QuestionColumn,
): SelfReportFormQuestion | undefined {
  return form?.questions.find(({ id }) => id === column.question.id);
}

function answerCell(
  question: SelfReportFormQuestion | undefined,
  answer: SelfReportAnswer | undefined,
): string {
  if (!question || !answer) return '';
  if (answer.answerText !== null) return answer.answerText;
  return question.options.find(({ id }) => id === answer.optionId)?.label ?? '';
}

/**
 * The columns of the versions exported, in the order of the bank: one per
 * question, or one per variant when its text or options changed. Scores are
 * not shown, so a change of scores alone keeps a single column.
 */
function columnsOf(forms: SelfReportForm[]): QuestionColumn[] {
  const columns = new Map<string, QuestionColumn>();
  const byVersion = [...forms].sort((a, b) => a.version - b.version);
  for (const form of byVersion) {
    for (const question of form.questions) {
      const key = variantKey(question);
      const column = columns.get(key) ?? {
        question,
        formIds: new Set<string>(),
        versions: [],
      };
      column.formIds.add(form.id);
      column.versions.push(form.version);
      columns.set(key, column);
    }
  }
  return [...columns.values()].sort(
    (a, b) =>
      a.question.displayOrder - b.question.displayOrder ||
      (a.versions[0] ?? 0) - (b.versions[0] ?? 0),
  );
}

/** What a reader of the sheet sees of a question: its text and options. */
function variantKey(question: SelfReportFormQuestion): string {
  return JSON.stringify([
    question.id,
    question.code,
    question.text,
    question.options.map(({ id, label }) => [id, label]),
  ]);
}
