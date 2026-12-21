// cspell:words fflate openpyxl chartsheet Müller Ünal
import { readFileSync } from 'node:fs';
import { Unzip } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildXlsx } from '../../../../test/support/xlsx-builder.js';
import { validateWorksheet } from './beneficiary-import.validator.js';
import { IMPORT_LIMITS, type ImportLimits } from './import-template.js';
import { WorkbookFormatError } from './workbook-format.error.js';
import { readFirstWorksheet } from './xlsx-reader.js';

const SHEET = 'xl/worksheets/sheet1.xml';

/** A workbook whose first worksheet is exactly `sheetData` inside `worksheet`. */
const withSheet = (sheetData: string, root = 'worksheet') =>
  buildXlsx({
    rows: [['shared 0', 'shared 1']],
    parts: { [SHEET]: `<${root}>${sheetData}</${root}>` },
  });

const rejects = (
  file: Uint8Array,
  message: string,
  limits: ImportLimits = IMPORT_LIMITS,
) =>
  expect(() => readFirstWorksheet(file, limits)).toThrow(
    expect.objectContaining({
      name: WorkbookFormatError.name,
      message: expect.stringContaining(message),
    }),
  );

const fixture = (name: string) =>
  new Uint8Array(
    readFileSync(
      new URL(
        `../../../../test/fixtures/beneficiaries/${name}`,
        import.meta.url,
      ),
    ),
  );

describe('readFirstWorksheet hardening', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('worksheet structure', () => {
    it.each([
      [
        'unbalanced tags',
        '<sheetData><row r="1"><c r="A1"><v>1</v></row></sheetData>',
      ],
      ['an attribute without quotes', '<sheetData><row r=1></row></sheetData>'],
      [
        'a repeated attribute',
        '<sheetData><row r="1" r="2"></row></sheetData>',
      ],
      [
        'attributes without a space between them',
        '<sheetData><row r="1"spans="1:2"></row></sheetData>',
      ],
      [
        'a bare ampersand',
        '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>a & b</t></is></c></row></sheetData>',
      ],
      [
        'an unknown entity',
        '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>&nbsp;</t></is></c></row></sheetData>',
      ],
      [
        'a NUL character PostgreSQL cannot store',
        '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>12&#0;34</t></is></c></row></sheetData>',
      ],
      [
        'a literal control character',
        '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>12\u000134</t></is></c></row></sheetData>',
      ],
      [
        'elements nested beyond the depth limit',
        `<sheetData/><extLst>${'<ext>'.repeat(70)}${'</ext>'.repeat(70)}</extLst>`,
      ],
    ])('rejects %s', (_case, sheetData) => {
      rejects(withSheet(sheetData), 'malformed XML');
    });

    it.each([
      ['a sheet without sheetData', '<sheetViews/>'],
      ['two sheetData sections', '<sheetData/><sheetData/>'],
      ['a row outside sheetData', '<row r="1"/>'],
      ['a cell outside a row', '<sheetData><c r="A1"><v>1</v></c></sheetData>'],
      [
        'a row inside a row',
        '<sheetData><row r="1"><row r="2"/></row></sheetData>',
      ],
      ['a non-numeric row number', '<sheetData><row r="x"/></sheetData>'],
      [
        'a cell reference to another row',
        '<sheetData><row r="1"><c r="A2"><v>1</v></c></row></sheetData>',
      ],
      [
        'a lowercase cell reference',
        '<sheetData><row r="1"><c r="a1"><v>1</v></c></row></sheetData>',
      ],
      [
        'a reversed cell reference',
        '<sheetData><row r="1"><c r="1A"><v>1</v></c></row></sheetData>',
      ],
    ])('rejects %s', (_case, sheetData) => {
      rejects(withSheet(sheetData), 'invalid structure');
    });

    it('rejects a first sheet whose root is not a worksheet', () => {
      rejects(withSheet('<sheetData/>', 'chartsheet'), 'not a valid XLSX');
    });

    it.each([
      [
        'repeated rows',
        '<row r="2"><c r="A2"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row>',
      ],
      [
        'unordered rows',
        '<row r="3"><c r="A3"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row>',
      ],
    ])('rejects %s', (_case, rows) => {
      rejects(
        withSheet(`<sheetData>${rows}</sheetData>`),
        'repeated or unordered rows',
      );
    });

    it.each([
      ['repeated cells', '<c r="A1"><v>1</v></c><c r="A1"><v>2</v></c>'],
      ['unordered cells', '<c r="B1"><v>1</v></c><c r="A1"><v>2</v></c>'],
    ])('rejects %s', (_case, cells) => {
      rejects(
        withSheet(`<sheetData><row r="1">${cells}</row></sheetData>`),
        'repeated or unordered cells',
      );
    });

    it('numbers rows and cells without references in order', () => {
      const sheet = readFirstWorksheet(
        withSheet(
          '<sheetData><row><c><v>1</v></c><c/><c><v>3</v></c></row><row r="4"><c><v>4</v></c></row><row><c><v>5</v></c></row></sheetData>',
        ),
        IMPORT_LIMITS,
      );

      expect(
        sheet.rows.map(({ rowNumber, cells }) => [
          rowNumber,
          [...cells.keys()],
        ]),
      ).toEqual([
        [1, [0, 2]],
        [4, [0]],
        [5, [0]],
      ]);
    });
  });

  describe('cell values', () => {
    it.each([
      ['a date stored as text', '<c r="A1" t="d"><v>2026-08-01</v></c>'],
      [
        'a formula result without its formula',
        '<c r="A1" t="str"><v>x</v></c>',
      ],
      ['a boolean other than 0 or 1', '<c r="A1" t="b"><v>2</v></c>'],
      ['an unknown type', '<c r="A1" t="x"><v>1</v></c>'],
      ['a number that is not one', '<c r="A1"><v>12abc</v></c>'],
    ])('marks %s as unsupported', (_case, cell) => {
      const sheet = readFirstWorksheet(
        withSheet(`<sheetData><row r="1">${cell}</row></sheetData>`),
        IMPORT_LIMITS,
      );

      expect(sheet.rows[0]?.cells.get(0)).toEqual({ kind: 'unsupported' });
    });

    it('marks a shared formula without its own value as a formula', () => {
      const sheet = readFirstWorksheet(
        withSheet(
          '<sheetData><row r="1"><c r="A1"><f t="shared" si="0"/><v>3</v></c></row></sheetData>',
        ),
        IMPORT_LIMITS,
      );

      expect(sheet.rows[0]?.cells.get(0)).toEqual({ kind: 'formula' });
    });

    it('skips the phonetic hints of an inline string', () => {
      const sheet = readFirstWorksheet(
        withSheet(
          '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Ana</t><rPh sb="0" eb="1"><t>hint</t></rPh></is></c></row></sheetData>',
        ),
        IMPORT_LIMITS,
      );

      expect(sheet.rows[0]?.cells.get(0)).toEqual({
        kind: 'text',
        value: 'Ana',
      });
    });
  });

  describe('limits', () => {
    it('rejects a cell beyond the column limit', () => {
      rejects(
        withSheet(
          '<sheetData><row r="1"><c r="AY1"><v>1</v></c></row></sheetData>',
        ),
        'more than 50 columns',
      );
    });

    it('rejects too many cells, empty ones included', () => {
      const cells = Array.from({ length: 6 }, () => '<c/>').join('');

      rejects(
        withSheet(`<sheetData><row r="1">${cells}</row></sheetData>`),
        'too many cells',
        {
          ...IMPORT_LIMITS,
          maxCells: 5,
        },
      );
    });

    it('rejects too many shared strings', () => {
      rejects(buildXlsx({ rows: [['a', 'b', 'c']] }), 'too many texts', {
        ...IMPORT_LIMITS,
        maxSharedStrings: 2,
      });
    });

    it.each([
      ['a shared string', buildXlsx({ rows: [['x'.repeat(11)]] })],
      ['an inline string', buildXlsx({ rows: [[{ inline: 'x'.repeat(11) }]] })],
    ])('rejects %s longer than the cell limit', (_case, file) => {
      rejects(file, 'exceeds 10 characters', {
        ...IMPORT_LIMITS,
        maxCellTextLength: 10,
      });
    });

    it('feeds the ZIP to fflate in small chunks, so a bomb is stopped early', () => {
      const push = vi.spyOn(Unzip.prototype, 'push');
      const padding = ' '.repeat(IMPORT_LIMITS.maxUncompressedBytes * 4);

      rejects(
        buildXlsx({
          rows: [['a']],
          parts: { 'xl/sharedStrings.xml': `<sst>${padding}</sst>` },
        }),
        'too large once uncompressed',
      );
      expect(push).toHaveBeenCalled();
      expect(
        Math.max(...push.mock.calls.map(([chunk]) => chunk.length)),
      ).toBeLessThanOrEqual(4096);
    });
  });

  describe('ZIP container', () => {
    it('reads entries written with data descriptors, as LibreOffice does', () => {
      const sheet = readFirstWorksheet(
        buildXlsx({ rows: [['a', 7]], streaming: true }),
        IMPORT_LIMITS,
      );

      expect(Object.fromEntries(sheet.rows[0]?.cells ?? [])).toEqual({
        0: { kind: 'text', value: 'a' },
        1: { kind: 'number', value: 7 },
      });
    });

    it('rejects a part that appears twice', () => {
      rejects(
        buildXlsx({ rows: [['a']], streaming: true, repeatPart: SHEET }),
        'repeated parts',
      );
    });

    it('rejects a workbook whose compressed data was damaged', () => {
      const file = buildXlsx({ rows: [['a'.repeat(5000)]] });
      const damaged = file.slice();
      const middle = Math.floor(file.length / 2);
      damaged.fill(0xff, middle, middle + 64);

      expect(() => readFirstWorksheet(damaged, IMPORT_LIMITS)).toThrow(
        WorkbookFormatError,
      );
    });
  });

  // Saved by Microsoft Excel 16 through COM automation, with synthetic data
  // (see test/fixtures/beneficiaries/generate_excel_fixtures.ps1).
  describe('workbooks written by Microsoft Excel', () => {
    it.each(['valid-excel-1900.xlsx', 'valid-excel-1904.xlsx'])(
      'reads %s: shared strings, leading zeros, special characters, dates and a blank row',
      (name) => {
        const result = validateWorksheet(
          readFirstWorksheet(fixture(name), IMPORT_LIMITS),
        );

        expect(result).toMatchObject({ totalRows: 2, rejectedRows: [] });
        expect(
          result.validRows.map(({ row, data }) => [
            row,
            data.fullName,
            data.documentNumber,
            data.phone,
            data.originSchool,
            data.admissionDate,
            data.currentSemester,
            data.sex,
          ]),
        ).toEqual([
          [
            2,
            "Ñandú Pérez-O'Connor & Cía",
            '0012345678',
            '3000000001',
            'Colegio "Árbol" <Norte>',
            '2026-08-01',
            2,
            'FEMALE',
          ],
          [
            4,
            'José Müller Ünal',
            '0000000042',
            '0300000002',
            'Institución Educativa Señor de los Milagros',
            '2026-02-15',
            1,
            'NOT_REPORTED',
          ],
        ]);
      },
    );
  });

  describe('workbooks written by openpyxl', () => {
    it('reads a workbook with inline strings and real date cells', () => {
      const result = validateWorksheet(
        readFirstWorksheet(fixture('valid-openpyxl.xlsx'), IMPORT_LIMITS),
      );

      expect(
        result.validRows.map(({ row, data }) => [
          row,
          data.documentNumber,
          data.admissionDate,
        ]),
      ).toEqual([
        [2, '1000000001', '2026-08-01'],
        [3, '000123', '2026-08-01'],
      ]);
      // Row 4 is valid on its own but repeats the email of row 2.
      expect(
        result.rejectedRows.map(({ row, reason, errors }) => [
          row,
          reason,
          errors[0]?.field,
        ]),
      ).toEqual([[4, 'DUPLICATE_IN_FILE', 'email']]);
    });

    it('keeps the Excel row numbers of a mixed workbook with a blank row', () => {
      const result = validateWorksheet(
        readFirstWorksheet(fixture('mixed-openpyxl.xlsx'), IMPORT_LIMITS),
      );

      expect(result.totalRows).toBe(5);
      expect(result.validRows.map(({ row }) => row)).toEqual([2]);
      expect(
        result.rejectedRows.map(({ row, reason, errors }) => [
          row,
          reason,
          errors[0]?.field,
        ]),
      ).toEqual([
        [3, 'INVALID_ROW', 'email'],
        [5, 'DUPLICATE_IN_FILE', 'documentNumber'],
        [6, 'INVALID_ROW', 'documentNumber'],
        [7, 'INVALID_ROW', 'cohortYear'],
      ]);
    });
  });
});
