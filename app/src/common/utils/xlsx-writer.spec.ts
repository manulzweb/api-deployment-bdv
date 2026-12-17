// cspell:words fflate rels inlineStr apos
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildXlsx, toSafeCellText } from './xlsx-writer.js';

const sheetXml = (file: Uint8Array): string => {
  const part = unzipSync(file)['xl/worksheets/sheet1.xml'];
  if (!part) throw new Error('No worksheet.');
  return strFromU8(part);
};

describe('toSafeCellText', () => {
  it.each(['=SUM(A1:A2)', '+57 300', '-1', '@cmd', '\tTab', '\rReturn'])(
    'keeps %j as text with a leading apostrophe',
    (value) => {
      expect(toSafeCellText(value)).toBe(`'${value}`);
    },
  );

  it('leaves ordinary text untouched, leading zeros included', () => {
    expect(toSafeCellText('0012345')).toBe('0012345');
    expect(toSafeCellText('Ingeniería de Sistemas')).toBe(
      'Ingeniería de Sistemas',
    );
  });

  it('drops characters XML does not allow and keeps tabs and new lines', () => {
    expect(toSafeCellText('a\u0000b\u0007c\nd\te\uFFFF')).toBe('abc\nd\te');
  });

  it('bounds the text to the length a cell holds', () => {
    expect(toSafeCellText('x'.repeat(40_000))).toHaveLength(32_766);
  });
});

describe('buildXlsx', () => {
  const file = buildXlsx({
    name: 'Self-reports',
    header: ['Name', 'Document'],
    rows: [
      ['A & B <c> "d"', '=HYPERLINK("http://example.com")'],
      ['Ñandú', '007'],
    ],
  });

  it('builds a ZIP with the parts of a workbook', () => {
    expect(Object.keys(unzipSync(file)).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
    ]);
  });

  it('stores every value as an escaped inline string, never a formula', () => {
    const xml = sheetXml(file);

    expect(xml).not.toContain('<f>');
    expect(xml).toContain('A &amp; B &lt;c&gt; &quot;d&quot;');
    expect(xml).toContain('&apos;=HYPERLINK(&quot;http://example.com&quot;)');
    expect(xml).toContain(
      '<c r="B3" t="inlineStr"><is><t xml:space="preserve">007</t></is></c>',
    );
    expect(xml).toContain('Ñandú');
  });

  it('cleans the sheet name', () => {
    const workbook = unzipSync(
      buildXlsx({ name: 'a/b:c'.repeat(10), header: ['x'], rows: [] }),
    )['xl/workbook.xml'];
    const name = /name="([^"]*)"/.exec(strFromU8(workbook ?? new Uint8Array()));

    expect(name?.[1]).toHaveLength(31);
    expect(name?.[1]).not.toMatch(/[/:]/);
  });

  it('names the columns after Z', () => {
    const header = Array.from({ length: 28 }, (_, index) => `c${index}`);
    expect(sheetXml(buildXlsx({ name: 's', header, rows: [] }))).toContain(
      '<c r="AB1"',
    );
  });
});
