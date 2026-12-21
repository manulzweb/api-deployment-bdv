// cspell:words fflate apos
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  optionId,
  syntheticForm,
} from '../../../../test/fixtures/self-reports.js';
import type {
  SelfReportAnswer,
  SelfReportSummary,
} from '../self-reports.types.js';
import {
  SelfReportWorkbookMapper,
  type SelfReportWorkbookInput,
} from './self-report-workbook.mapper.js';

const row = (
  overrides: Partial<SelfReportSummary> = {},
): SelfReportSummary => ({
  id: 'r1',
  iesId: 'ies-a',
  iesName: 'Synthetic University',
  beneficiaryId: 'b1',
  documentNumber: '0012345',
  fullName: 'Synthetic Student',
  programId: 'prog-1',
  programName: 'Synthetic Program',
  periodId: 'p1',
  windowName: 'March',
  formId: 'form-v1',
  trend: 'POSITIVE',
  submittedAt: new Date('2027-03-10T15:30:00.000Z'),
  ...overrides,
});

const summary = (rows: SelfReportSummary[]): SelfReportWorkbookInput => ({
  format: 'SUMMARY',
  rows,
  answers: new Map(),
  forms: new Map(),
});

const sheetOf = (
  input: SelfReportSummary[] | SelfReportWorkbookInput,
): string =>
  strFromU8(
    unzipSync(
      SelfReportWorkbookMapper.toWorkbook(
        Array.isArray(input) ? summary(input) : input,
      ),
    )['xl/worksheets/sheet1.xml'] ?? new Uint8Array(),
  );

const cellsOf = (xml: string): string[] =>
  [...xml.matchAll(/<t xml:space="preserve">([^<]*)<\/t>/g)].map(
    ([, text]) => text ?? '',
  );

describe('SelfReportWorkbookMapper', () => {
  it('writes the proposed header and one row per report', () => {
    expect(cellsOf(sheetOf([row()]))).toEqual([
      'Fecha de envío (Colombia)',
      'Estudiante',
      'Documento',
      'Tendencia',
      'Universidad',
      'Programa',
      '2027-03-10 10:30',
      'Synthetic Student',
      '0012345',
      'Positiva',
      'Synthetic University',
      'Synthetic Program',
    ]);
  });

  it('writes the date in Colombia, also across midnight UTC', () => {
    const cells = cellsOf(
      sheetOf([row({ submittedAt: new Date('2027-04-01T03:00:00.000Z') })]),
    );
    expect(cells[6]).toBe('2027-03-31 22:00');
  });

  it('leaves the answers out of the summary, even when they were read', () => {
    const answers = new Map([
      [
        'r1',
        [
          {
            questionId: 'sq-1',
            optionId: optionId('sq-1', 'ALWAYS'),
            answerText: null,
          },
        ],
      ],
    ]);
    const xml = sheetOf({ ...summary([row()]), answers });

    expect(xml).not.toMatch(/Siempre|Synthetic question/);
  });

  it('keeps a name that starts like a formula as text', () => {
    const cells = cellsOf(sheetOf([row({ fullName: '=1+1' })]));
    expect(cells[7]).toBe('&apos;=1+1');
  });

  it('leaves empty cells for a missing trend, IES or program', () => {
    const cells = cellsOf(
      sheetOf([row({ trend: null, iesName: null, programName: null })]),
    );
    expect(cells.slice(9)).toEqual(['', '', '']);
  });

  it('writes only the header when nothing matches', () => {
    expect(cellsOf(sheetOf([]))).toHaveLength(6);
  });
});

describe('SelfReportWorkbookMapper, DETAILED', () => {
  const form = syntheticForm();
  const answers: SelfReportAnswer[] = [
    {
      questionId: 'sq-1',
      optionId: optionId('sq-1', 'ALWAYS'),
      answerText: null,
    },
    { questionId: 'sq-3', optionId: optionId('sq-3', 'YES'), answerText: null },
    { questionId: 'sq-4', optionId: null, answerText: 'Tutoring' },
  ];
  const input = (rows: SelfReportSummary[]): SelfReportWorkbookInput => ({
    format: 'DETAILED',
    rows,
    answers: new Map([['r1', answers]]),
    forms: new Map([[form.id, form]]),
  });

  it('adds the version and one column per question, in the order of the bank', () => {
    const cells = cellsOf(sheetOf(input([row()])));

    expect(cells.slice(6, 12)).toEqual([
      'Versión del formulario',
      'S1. Synthetic question 1',
      'S2. Synthetic question 2',
      'S3. Synthetic question 3',
      'S4. Synthetic question 4',
      'S5. Synthetic question 5',
    ]);
  });

  it('writes the label chosen or the text, and empty cells for the rest', () => {
    const cells = cellsOf(sheetOf(input([row()])));

    expect(cells.slice(18)).toEqual(['1', 'Siempre', '', 'Sí', 'Tutoring', '']);
  });

  it('leaves the answer cells empty for a report without itemized answers', () => {
    const cells = cellsOf(sheetOf(input([row({ id: 'legacy' })])));

    expect(cells.slice(18)).toEqual(['1', '', '', '', '', '']);
  });
});

describe('SelfReportWorkbookMapper, DETAILED across versions', () => {
  const v1 = syntheticForm();
  /** Version 2: sq-1 got a new text and its "Siempre" a new label. */
  const v2 = syntheticForm({
    id: 'form-v2',
    version: 2,
    questions: v1.questions.map((question) =>
      question.id === 'sq-1'
        ? {
            ...question,
            text: 'Synthetic question 1, reworded',
            options: question.options.map((option) =>
              option.value === 'ALWAYS'
                ? { ...option, label: 'Siempre (revisado)' }
                : option,
            ),
          }
        : question,
    ),
  });
  const always: SelfReportAnswer = {
    questionId: 'sq-1',
    optionId: optionId('sq-1', 'ALWAYS'),
    answerText: null,
  };
  const twoVersions = (
    forms: (typeof v1)[],
    rows = [
      row({ id: 'r1', formId: 'form-v1' }),
      row({ id: 'r2', formId: forms[1]?.id ?? '' }),
    ],
  ): SelfReportWorkbookInput => ({
    format: 'DETAILED',
    rows,
    answers: new Map([
      ['r1', [always]],
      ['r2', [always]],
    ]),
    forms: new Map(forms.map((form) => [form.id, form])),
  });
  /** The cells of one sheet row of the generated file, header first. */
  const sheetRows = (input: SelfReportWorkbookInput): string[][] => {
    const cells = cellsOf(sheetOf(input));
    const width = cells.length / (input.rows.length + 1);
    return Array.from({ length: input.rows.length + 1 }, (_, index) =>
      cells.slice(index * width, (index + 1) * width),
    );
  };

  it('gives each variant of a changed question its own column, named after its versions', () => {
    const [header] = sheetRows(twoVersions([v1, v2]));

    expect(header?.slice(6, 9)).toEqual([
      'Versión del formulario',
      'S1. Synthetic question 1 (v1)',
      'S1. Synthetic question 1, reworded (v2)',
    ]);
    expect(header?.[9]).toBe('S2. Synthetic question 2');
  });

  it('reads each answer with the version the student answered', () => {
    const [, old, fresh] = sheetRows(twoVersions([v1, v2]));

    expect(old?.slice(6, 9)).toEqual(['1', 'Siempre', '']);
    expect(fresh?.slice(6, 9)).toEqual(['2', '', 'Siempre (revisado)']);
  });

  it('keeps a single column when the versions show the question the same way', () => {
    const same = syntheticForm({ id: 'form-v2', version: 2 });
    const [header, old, fresh] = sheetRows(twoVersions([v1, same]));

    expect(header?.slice(6, 8)).toEqual([
      'Versión del formulario',
      'S1. Synthetic question 1',
    ]);
    expect(old?.slice(6, 8)).toEqual(['1', 'Siempre']);
    expect(fresh?.slice(6, 8)).toEqual(['2', 'Siempre']);
  });

  it('keeps a single column when only the scores changed, since they are not shown', () => {
    const newScores = syntheticForm({
      id: 'form-v2',
      version: 2,
      questions: v1.questions.map((question) => ({
        ...question,
        options: question.options.map((option) => ({ ...option, score: 0 })),
      })),
    });
    const [header] = sheetRows(twoVersions([v1, newScores]));

    expect(header?.[7]).toBe('S1. Synthetic question 1');
    expect(header?.[8]).toBe('S2. Synthetic question 2');
  });
});

it('places the municipal logo above the Spanish headings', () => {
  const parts = unzipSync(
    SelfReportWorkbookMapper.toWorkbook(summary([row()]), 'Filtros'),
  );
  expect(parts['xl/media/image1.png'].slice(0, 4)).toEqual(
    new Uint8Array([137, 80, 78, 71]),
  );
  expect(strFromU8(parts['xl/worksheets/sheet1.xml'])).toContain('ht="52"');
  expect(strFromU8(parts['xl/drawings/_rels/drawing1.xml.rels'])).toContain(
    '../media/image1.png',
  );
});
