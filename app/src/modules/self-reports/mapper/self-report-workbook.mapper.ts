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
  'Submitted at (Colombia)',
  'Student',
  'Document',
  'Trend',
  'University',
  'Program',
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

/** Maps the rows of the export to an XLSX workbook. */
export const SelfReportWorkbookMapper = {
  /**
   * One row per self-report, in the order given. The trend is its code; an
   * IES or program that no longer exists leaves its cell empty. In the
   * DETAILED format each question gets a column (every question of the
   * versions exported, in the order of the bank): the label of the option
   * chosen or the text written, empty when not asked or not answered.
   */
  toWorkbook(input: SelfReportWorkbookInput): Uint8Array {
    const questions =
      input.format === 'DETAILED' ? questionsOf([...input.forms.values()]) : [];
    return buildXlsx({
      name: 'Self-reports',
      header: [...SUMMARY_HEADER, ...detailHeader(input.format, questions)],
      rows: input.rows.map((row) => [
        ...summaryCells(row),
        ...detailCells(input, row, questions),
      ]),
    });
  },
};

function summaryCells(row: SelfReportSummary): string[] {
  return [
    COLOMBIA_DATE_TIME.format(row.submittedAt),
    row.fullName,
    row.documentNumber,
    row.trend ?? '',
    row.iesName ?? '',
    row.programName ?? '',
  ];
}

function detailHeader(
  format: SelfReportWorkbookInput['format'],
  questions: SelfReportFormQuestion[],
): string[] {
  if (format === 'SUMMARY') return [];
  return [
    'Form version',
    ...questions.map(({ code, text }) => `${code}. ${text}`),
  ];
}

function detailCells(
  input: SelfReportWorkbookInput,
  row: SelfReportSummary,
  questions: SelfReportFormQuestion[],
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
    ...questions.map((question) =>
      answerCell(question, answers.get(question.id)),
    ),
  ];
}

function answerCell(
  question: SelfReportFormQuestion,
  answer: SelfReportAnswer | undefined,
): string {
  if (!answer) return '';
  if (answer.answerText !== null) return answer.answerText;
  return question.options.find(({ id }) => id === answer.optionId)?.label ?? '';
}

/** Every question of the versions, once each, in the order of the bank. */
function questionsOf(forms: SelfReportForm[]): SelfReportFormQuestion[] {
  const byId = new Map(
    forms.flatMap(({ questions }) => questions.map((q) => [q.id, q])),
  );
  return [...byId.values()].sort((a, b) => a.displayOrder - b.displayOrder);
}
