// cspell:words fflate
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildXlsx } from '../../../../test/support/xlsx-builder.js';
import { IMPORT_LIMITS, type ImportLimits } from './import-template.js';
import { WorkbookFormatError } from './workbook-format.error.js';
import { readFirstWorksheet } from './xlsx-reader.js';

const read = (file: Uint8Array, limits: ImportLimits = IMPORT_LIMITS) =>
  readFirstWorksheet(file, limits);

const cellsOf = (file: Uint8Array) =>
  read(file).rows.map(({ rowNumber, cells }) => ({
    rowNumber,
    cells: Object.fromEntries(cells),
  }));

describe('readFirstWorksheet', () => {
  it('reads shared strings, inline strings, numbers and booleans', () => {
    const file = buildXlsx({
      rows: [['name', 7, true, { inline: 'inline' }, '0012']],
    });

    expect(cellsOf(file)).toEqual([
      {
        rowNumber: 1,
        cells: {
          0: { kind: 'text', value: 'name' },
          1: { kind: 'number', value: 7 },
          2: { kind: 'boolean', value: true },
          3: { kind: 'text', value: 'inline' },
          4: { kind: 'text', value: '0012' },
        },
      },
    ]);
  });

  it('keeps the worksheet row numbers and skips empty rows and cells', () => {
    const file = buildXlsx({
      rows: [
        ['a'],
        { at: 3, cells: [null, null] },
        { at: 5, cells: [null, 'b'] },
      ],
    });

    expect(cellsOf(file)).toEqual([
      { rowNumber: 1, cells: { 0: { kind: 'text', value: 'a' } } },
      { rowNumber: 5, cells: { 1: { kind: 'text', value: 'b' } } },
    ]);
  });

  it('marks formulas and error cells instead of using their values', () => {
    const file = buildXlsx({
      rows: [[{ formula: 'SUM(1,2)', cached: 3 }, { error: '#N/A' }]],
    });

    expect(cellsOf(file)[0]?.cells).toEqual({
      0: { kind: 'formula' },
      1: { kind: 'unsupported' },
    });
  });

  it('joins rich text runs and ignores phonetic hints of shared strings', () => {
    const file = buildXlsx({
      rows: [['placeholder']],
      parts: {
        'xl/sharedStrings.xml':
          '<sst><si><r><t>Ana </t></r><r><t>María</t></r><rPh><t>hint</t></rPh></si></sst>',
      },
    });

    expect(cellsOf(file)[0]?.cells[0]).toEqual({
      kind: 'text',
      value: 'Ana María',
    });
  });

  it('reports the 1904 date system', () => {
    expect(read(buildXlsx({ rows: [['a']], date1904: true })).date1904).toBe(
      true,
    );
    expect(read(buildXlsx({ rows: [['a']] })).date1904).toBe(false);
  });

  describe('rejects', () => {
    const rejects = (
      file: Uint8Array,
      message: string | RegExp,
      limits: ImportLimits = IMPORT_LIMITS,
    ) =>
      expect(() => read(file, limits)).toThrow(
        expect.objectContaining({
          name: WorkbookFormatError.name,
          message: expect.stringMatching(message),
        }),
      );

    it('an empty file', () => {
      rejects(new Uint8Array(), 'empty');
    });

    it('a file larger than the limit before opening it', () => {
      const file = new Uint8Array(IMPORT_LIMITS.maxFileBytes + 1);
      file.set([0x50, 0x4b, 0x03, 0x04]);

      rejects(file, 'maximum size');
    });

    it('content that is not a ZIP container', () => {
      rejects(strToU8('fullName,documentNumber\nAna,1'), 'not a valid XLSX');
    });

    it('a corrupted or truncated workbook', () => {
      const file = buildXlsx({ rows: [['a']] });

      rejects(
        file.slice(0, Math.floor(file.byteLength / 2)),
        'not a valid XLSX',
      );
    });

    it('a ZIP that is not a workbook', () => {
      rejects(zipSync({ 'notes.txt': strToU8('hello') }), 'not a valid XLSX');
    });

    it('a part that inflates beyond the limit (zip bomb)', () => {
      const padding = ' '.repeat(IMPORT_LIMITS.maxUncompressedBytes + 1);
      const file = buildXlsx({
        rows: [['a']],
        parts: { 'xl/sharedStrings.xml': `<sst>${padding}</sst>` },
      });

      expect(file.byteLength).toBeLessThan(IMPORT_LIMITS.maxFileBytes);
      rejects(file, 'too large once uncompressed');
    });

    it('a workbook with too many parts', () => {
      const parts = Object.fromEntries(
        Array.from({ length: 5 }, (_, index) => [`extra/${index}.xml`, '<a/>']),
      );

      rejects(buildXlsx({ rows: [['a']], parts }), 'too many parts', {
        ...IMPORT_LIMITS,
        maxZipEntries: 8,
      });
    });

    it('a macro-enabled workbook', () => {
      rejects(
        buildXlsx({
          rows: [['a']],
          parts: { 'xl/vbaProject.bin': new Uint8Array([1, 2]) },
        }),
        'Macro-enabled',
      );
    });

    it('a first sheet that is an external link', () => {
      rejects(
        buildXlsx({
          rows: [['a']],
          sheetTarget: 'https://example.com/sheet.xml',
          sheetTargetMode: 'External',
        }),
        'external link',
      );
    });

    it.each([
      '../../etc/passwd',
      '/docProps/app.xml',
      'worksheets/../../x.xml',
    ])('a sheet path outside xl/worksheets (%s)', (sheetTarget) => {
      rejects(buildXlsx({ rows: [['a']], sheetTarget }), 'not a valid XLSX');
    });

    it('a document type declaration in a part', () => {
      rejects(
        buildXlsx({
          rows: [['a']],
          parts: {
            'xl/sharedStrings.xml': '<!DOCTYPE sst [<!ENTITY a "b">]><sst/>',
          },
        }),
        'document type declaration',
      );
    });

    it('more data rows than allowed', () => {
      const rows = Array.from({ length: 4 }, (_, index) => [`row ${index}`]);

      rejects(buildXlsx({ rows }), 'maximum of 2 data rows', {
        ...IMPORT_LIMITS,
        maxDataRows: 2,
      });
    });

    it('a shared string index that does not exist', () => {
      rejects(
        buildXlsx({
          rows: [['a']],
          parts: { 'xl/sharedStrings.xml': '<sst/>' },
        }),
        'not a valid XLSX',
      );
    });
  });
});
