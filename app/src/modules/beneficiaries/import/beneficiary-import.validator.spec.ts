import { template } from './spanish-template.js';
import { describe, expect, it } from 'vitest';
import { emailOfLength } from '../../../../test/fixtures/beneficiaries.js';
import {
  buildXlsx,
  type CellInput,
} from '../../../../test/factories/xlsx-builder.js';
import { validateWorksheet } from './beneficiary-import.validator.js';
import {
  IMPORT_COLUMNS,
  IMPORT_LIMITS,
  type ImportColumn,
} from './import-template.js';
import { WorkbookFormatError } from './workbook-format.error.js';
import { readFirstWorksheet } from './xlsx-reader.js';

/** Synthetic row in template order; no real person is described here. */
const row = (
  overrides: Partial<Record<ImportColumn, CellInput>> = {},
): CellInput[] => {
  const documentNumber = overrides.documentNumber ?? '1000000001';
  const suffix =
    typeof documentNumber === 'object'
      ? JSON.stringify(documentNumber)
      : String(documentNumber);
  const values: Record<ImportColumn, CellInput> = {
    fullName: 'Test Student',
    documentNumber,
    // One email per document, so only the tests about emails repeat one.
    email: `student-${suffix}@example.com`,
    phone: '3001234567',
    originSchool: 'Test School',
    iesId: 'ies-a',
    programId: 'program-a',
    currentSemester: 1,
    admissionDate: '2026-08-01',
    cohortYear: 2026,
    ...overrides,
    sex: overrides.sex ?? 'NOT_REPORTED',
  };
  return IMPORT_COLUMNS.map((column) => values[column]);
};

const header: CellInput[] = [...IMPORT_COLUMNS];

const validate = (
  rows: Parameters<typeof buildXlsx>[0]['rows'],
  date1904 = false,
) =>
  validateWorksheet(
    readFirstWorksheet(buildXlsx({ rows, date1904 }), IMPORT_LIMITS),
  );

const errorsOf = (cells: CellInput[]) =>
  validate([header, cells]).rejectedRows[0]?.errors;

describe('validateWorksheet', () => {
  it('accepts a valid workbook and keeps the worksheet row numbers', () => {
    const result = validate([
      header,
      row(),
      row({ documentNumber: '0012345' }),
    ]);

    expect(result.totalRows).toBe(2);
    expect(result.rejectedRows).toEqual([]);
    expect(result.validRows).toEqual([
      {
        row: 2,
        data: {
          fullName: 'Test Student',
          documentNumber: '1000000001',
          email: 'student-1000000001@example.com',
          phone: '3001234567',
          sex: 'NOT_REPORTED',
          originSchool: 'Test School',
          iesId: 'ies-a',
          programId: 'program-a',
          currentSemester: 1,
          admissionDate: '2026-08-01',
          cohortYear: 2026,
        },
      },
      expect.objectContaining({ row: 3 }),
    ]);
  });

  it('keeps the leading zeros of a document number stored as text', () => {
    const [valid] = validate([
      header,
      row({ documentNumber: '000123' }),
    ]).validRows;

    expect(valid?.data.documentNumber).toBe('000123');
  });

  it('accepts the headers in any order', () => {
    const reversedHeader = [...IMPORT_COLUMNS].reverse();
    const result = validate([reversedHeader, row().reverse()]);

    expect(result.validRows).toHaveLength(1);
  });

  it('accepts text integers and Excel date serials in both date systems', () => {
    const result1900 = validate([
      header,
      row({ currentSemester: '3', cohortYear: ' 2026 ', admissionDate: 46235 }),
    ]);
    const result1904 = validate([header, row({ admissionDate: 44773 })], true);

    expect(result1900.validRows[0]?.data).toMatchObject({
      currentSemester: 3,
      cohortYear: 2026,
      admissionDate: '2026-08-01',
    });
    expect(result1904.validRows[0]?.data.admissionDate).toBe('2026-08-01');
  });

  it('skips blank rows and mixes valid and rejected rows', () => {
    const result = validate([
      header,
      row(),
      { at: 4, cells: row({ email: 'not-an-email', documentNumber: '2' }) },
      { at: 6, cells: row({ documentNumber: '3' }) },
    ]);

    expect(result.totalRows).toBe(3);
    expect(result.validRows.map(({ row: number }) => number)).toEqual([2, 6]);
    expect(result.rejectedRows).toEqual([
      {
        row: 4,
        reason: 'INVALID_ROW',
        errors: [{ field: 'email', message: expect.any(String) }],
      },
    ]);
  });

  it('rejects later rows that repeat a document number', () => {
    const result = validate([
      header,
      row(),
      row({ email: 'other@example.com' }),
      row(),
    ]);

    expect(result.validRows.map(({ row: number }) => number)).toEqual([2]);
    expect(result.rejectedRows).toEqual([
      {
        row: 3,
        reason: 'DUPLICATE_IN_FILE',
        errors: [
          {
            field: 'documentNumber',
            message: 'The document number is repeated: row 2 already uses it.',
          },
        ],
      },
      expect.objectContaining({ row: 4 }),
    ]);
  });

  it('rejects later rows that repeat an email, ignoring case', () => {
    const result = validate([
      header,
      row({ documentNumber: '1', email: 'shared@example.com' }),
      row({ documentNumber: '2', email: 'SHARED@example.com' }),
    ]);

    expect(result.validRows.map(({ row: number }) => number)).toEqual([2]);
    expect(result.rejectedRows).toEqual([
      {
        row: 3,
        reason: 'DUPLICATE_IN_FILE',
        errors: [
          {
            field: 'email',
            message: 'The email is repeated: row 2 already uses it.',
          },
        ],
      },
    ]);
  });

  it('lets a later valid row use the document of an earlier rejected one', () => {
    const result = validate([header, row({ email: 'bad' }), row()]);

    expect(result.validRows.map(({ row: number }) => number)).toEqual([3]);
  });

  it.each([
    ['a missing required value', { fullName: null }, 'fullName'],
    ['an invalid email', { email: 'invalid-email' }, 'email'],
    ['an invalid phone', { phone: '12' }, 'phone'],
    [
      'a document with lost precision',
      { documentNumber: 1000000000000000 },
      'documentNumber',
    ],
    ['a decimal phone', { phone: 3001234567.5 }, 'phone'],
    ['a decimal semester', { currentSemester: 1.5 }, 'currentSemester'],
    ['a negative semester', { currentSemester: -1 }, 'currentSemester'],
    ['a text semester', { currentSemester: 'first' }, 'currentSemester'],
    ['a cohort year out of range', { cohortYear: 1800 }, 'cohortYear'],
    [
      'a date in another format',
      { admissionDate: '01/08/2026' },
      'admissionDate',
    ],
    ['an impossible date', { admissionDate: '2026-02-30' }, 'admissionDate'],
    ['a date with time', { admissionDate: 46235.5 }, 'admissionDate'],
    [
      'a formula',
      { cohortYear: { formula: 'YEAR(TODAY())', cached: 2026 } },
      'cohortYear',
    ],
    ['an error cell', { email: { error: '#REF!' } }, 'email'],
    ['a boolean cell', { originSchool: true }, 'originSchool'],
  ])('reports %s on its field', (_case, overrides, field) => {
    expect(errorsOf(row(overrides))).toEqual([
      { field, message: expect.any(String) },
    ]);
  });

  it.each([
    ['1900', false, 2_958_465],
    ['1904', true, 2_957_003],
  ])(
    'accepts the last day Excel stores in the %s system and nothing later',
    (_system, date1904, lastSerial) => {
      const result = validate(
        [
          header,
          row({ admissionDate: lastSerial }),
          row({ documentNumber: '2', admissionDate: lastSerial + 1 }),
        ],
        date1904,
      );

      expect(result.validRows[0]?.data.admissionDate).toBe('9999-12-31');
      expect(result.rejectedRows).toEqual([
        expect.objectContaining({
          row: 3,
          errors: [expect.objectContaining({ field: 'admissionDate' })],
        }),
      ]);
    },
  );

  it('applies the 254-character email limit to workbook rows', () => {
    const result = validate([
      header,
      row({ email: emailOfLength(254) }),
      row({ documentNumber: '2', email: emailOfLength(255) }),
    ]);

    expect(result.validRows.map(({ row: number }) => number)).toEqual([2]);
    expect(result.rejectedRows[0]?.errors).toEqual([
      { field: 'email', message: expect.any(String) },
    ]);
  });

  it('reports every problem of a row at once', () => {
    const errors = errorsOf(
      row({ fullName: '   ', email: 'bad', currentSemester: 0 }),
    );

    expect(errors?.map(({ field }) => field)).toEqual([
      'fullName',
      'email',
      'currentSemester',
    ]);
  });

  it('rejects a value outside the template columns', () => {
    expect(errorsOf([...row(), 'extra'])).toEqual([
      { field: null, message: 'Column L is not part of the template.' },
    ]);
  });

  it('does not echo personal data in the messages', () => {
    const errors = errorsOf(
      row({ email: 'secret-person@invalid', documentNumber: 123 }),
    );

    expect(JSON.stringify(errors)).not.toMatch(/secret-person|123/);
  });

  describe('rejects the whole workbook when', () => {
    const rejects = (rows: Parameters<typeof validate>[0], message: string) =>
      expect(() => validate(rows)).toThrow(
        expect.objectContaining({
          name: WorkbookFormatError.name,
          message: expect.stringContaining(message),
        }),
      );

    it('it is empty', () => {
      rejects([], 'Row 1 must contain the template headers.');
    });

    it('it has headers but no data', () => {
      rejects([header], 'no data rows');
    });

    it('the headers do not start in row 1', () => {
      rejects(
        [
          { at: 2, cells: header },
          { at: 3, cells: row() },
        ],
        'Row 1 must contain',
      );
    });

    it('a header is missing', () => {
      rejects([header.slice(0, -1), row()], 'Missing headers: cohortYear.');
    });

    it('a header is unknown', () => {
      rejects([[...header, 'role'], row()], 'Column L has an unknown header.');
    });

    it('a header is repeated', () => {
      rejects([[...header, 'email'], row()], 'The header "email" is repeated.');
    });
  });
});

it('preserves safe integers and detects grouped duplicate documents', () => {
  const result = validate([
    header,
    row({ documentNumber: 1045678, phone: 3001234567 }),
    row({ documentNumber: '1.045.678' }),
  ]);
  expect(result.validRows[0]?.data).toMatchObject({
    documentNumber: '1045678',
    phone: '3001234567',
  });
  expect(result.rejectedRows[0]?.reason).toBe('DUPLICATE_IN_FILE');
});

it('reads the downloadable template with Spanish labels', () => {
  const sheet = readFirstWorksheet(template(), IMPORT_LIMITS);
  const data = readFirstWorksheet(
    buildXlsx({ rows: [header, row({ sex: 'Femenino' })] }),
    IMPORT_LIMITS,
  );
  sheet.rows.push(...data.rows.slice(1));
  expect(validateWorksheet(sheet).validRows[0]?.data.sex).toBe('FEMALE');
});
