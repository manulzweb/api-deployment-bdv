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
      'Submitted at (Colombia)',
      'Student',
      'Document',
      'Trend',
      'University',
      'Program',
      '2027-03-10 10:30',
      'Synthetic Student',
      '0012345',
      'POSITIVE',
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
      'Form version',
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
