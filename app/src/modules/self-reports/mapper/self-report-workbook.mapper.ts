import { institutionalWorkbook } from './institutional-workbook.js';
import { buildXlsx } from '../../../common/utils/xlsx-writer.js';
import type {
  SelfReportAnswer,
  SelfReportForm,
  SelfReportFormQuestion,
  SelfReportSummary,
} from '../self-reports.types.js';

/** Name of the downloaded file. */
export const SELF_REPORT_EXPORT_FILE_NAME = 'self-reports.xlsx';

/**
 * Columns of section 9.3 of the functional design (date, student, trend,
 * university, program) plus the document. The DETAILED export adds the
 * version answered and one column per question.
 */
const SUMMARY_HEADER = [
  'Fecha de envío (Colombia)',
  'Estudiante',
  'Documento',
  'Tendencia',
  'Universidad',
  'Programa',
];

/** Dates in Colombia, as `2027-03-10 10:00`, the same for every reader. */
const COLOMBIA_DATE_TIME = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Bogota',
  dateStyle: 'short',
  timeStyle: 'short',
});

/** What the workbook is built from (see `SelfReportExport`). */
export interface SelfReportWorkbookInput {
  format: 'SUMMARY' | 'DETAILED';
  rows: SelfReportSummary[];
  answers: Map<string, SelfReportAnswer[]>;
  forms: Map<string, SelfReportForm>;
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

/** Maps the rows of the export to an XLSX workbook. */
export const SelfReportWorkbookMapper = {
  /**
   * One row per self-report, in the order given. The trend is localized; an
   * IES or program that no longer exists leaves its cell empty. In the
   * DETAILED format each question gets a column (in the order of the bank):
   * the label of the option chosen or the text written, read from the
   * version the student answered, and empty when not asked or not answered.
   */
  toWorkbook(input: SelfReportWorkbookInput, filters?: string): Uint8Array {
    const columns =
      input.format === 'DETAILED' ? columnsOf([...input.forms.values()]) : [];
    const book = buildXlsx({
      name: 'Autorreportes',
      header: filters
        ? [
            'Beca de tu Vida · Autorreportes',
            COLOMBIA_DATE_TIME.format(new Date()) + ' (Colombia)',
            filters,
          ]
        : [...SUMMARY_HEADER, ...detailHeader(input.format, columns)],
      rows: [
        ...(filters
          ? [[...SUMMARY_HEADER, ...detailHeader(input.format, columns)]]
          : []),
        ...input.rows.map((row) => [
          ...summaryCells(row),
          ...detailCells(input, row, columns),
        ]),
      ],
    });
    return filters ? institutionalWorkbook(book) : book;
  },
};

function summaryCells(row: SelfReportSummary): string[] {
  return [
    COLOMBIA_DATE_TIME.format(row.submittedAt),
    row.fullName,
    row.documentNumber,
    row.trend
      ? {
          ON_ALERT: 'En alerta',
          NEUTRAL: 'Neutral',
          POSITIVE: 'Positiva',
          VERY_POSITIVE: 'Muy positiva',
        }[row.trend]
      : '',
    row.iesName ?? '',
    row.programName ?? '',
  ];
}

function detailHeader(
  format: SelfReportWorkbookInput['format'],
  columns: QuestionColumn[],
): string[] {
  if (format === 'SUMMARY') return [];
  return [
    'Versión del formulario',
    ...columns.map((column) => columnTitle(column, columns)),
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
): string[] {
  if (input.format === 'SUMMARY') return [];
  const form = input.forms.get(row.formId);
  const answers = new Map(
    (input.answers.get(row.id) ?? []).map((answer) => [
      answer.questionId,
      answer,
    ]),
  );
  return [
    form ? String(form.version) : '',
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
