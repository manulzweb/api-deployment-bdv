// cspell:words fflate apos rels xlnm
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { WorkbookColumnType } from '../enums/index.js';
import {
  filtersText,
  institutionalWorkbook,
  type WorkbookColumn,
  type WorkbookHeading,
} from './institutional-workbook.js';

const HEADING: WorkbookHeading = {
  title: 'Notas',
  filters: [{ label: 'Periodo', value: '2026-1' }],
  requester: 'Ana & Co',
  generatedAt: new Date('2026-12-21T15:30:00.000Z'),
};

const COLUMNS: WorkbookColumn[] = [
  { header: 'Nombre', type: WorkbookColumnType.TEXT, width: 30 },
  {
    header: 'Estado',
    type: WorkbookColumnType.TEXT,
    labels: { PASSED: 'Aprobado' },
  },
  { header: 'Convocatoria', type: WorkbookColumnType.INTEGER },
  { header: 'Nota', type: WorkbookColumnType.DECIMAL },
  { header: 'Asistencia', type: WorkbookColumnType.PERCENT },
  { header: 'Fecha', type: WorkbookColumnType.DATE },
  { header: 'Enviado', type: WorkbookColumnType.DATE_TIME },
];

function filesOf(rows: unknown[][], sheetMaxRows?: number) {
  const book = institutionalWorkbook(HEADING, COLUMNS, sheetMaxRows);
  for (const row of rows) book.add(row);
  const result = book.finish();
  const files = unzipSync(result.bytes);
  const text = (path: string) => strFromU8(files[path] ?? new Uint8Array());
  return { result, files, text };
}

const fullRow = (name: string): unknown[] => [
  name,
  'PASSED',
  2024,
  4.25,
  0.955,
  '2026-12-18',
  new Date('2027-03-10T15:30:00.000Z'),
];

describe('institutionalWorkbook', () => {
  it('writes the heading: title, generation, filters and column names', () => {
    const sheet = filesOf([]).text('xl/worksheets/sheet1.xml');

    expect(sheet).toContain('Beca de tu Vida — Notas');
    expect(sheet).toMatch(
      /Generado el 21 de diciembre de 2026.*por Ana &amp; Co/,
    );
    expect(sheet).toContain('Filtros: Periodo: 2026-1');
    expect(sheet).toContain('<c r="A4" s="3" t="inlineStr">');
    expect(sheet).toContain('<c r="G4" s="3" t="inlineStr">');
  });

  it('types each cell by its column and translates codes', () => {
    const sheet = filesOf([fullRow('Ana')]).text('xl/worksheets/sheet1.xml');

    expect(sheet).toContain('Aprobado');
    expect(sheet).toContain('<c r="C5" s="4"><v>2024</v></c>');
    expect(sheet).toContain('<c r="D5" s="5"><v>4.25</v></c>');
    expect(sheet).toContain('<c r="E5" s="6"><v>0.955</v></c>');
    expect(sheet).toContain('<c r="F5" s="7"><v>46374</v></c>');
    // 10:30 in Colombia: 46456 + 10.5 / 24.
    expect(sheet).toContain('<c r="G5" s="8"><v>46456.4375</v></c>');
  });

  it('leaves null cells empty and keeps text that starts like a formula', () => {
    const sheet = filesOf([['=1+1', null, null, null, null, null, null]]).text(
      'xl/worksheets/sheet1.xml',
    );

    expect(sheet).toContain('&apos;=1+1');
    expect(sheet).not.toContain('r="B5"');
  });

  it('freezes the heading, filters the table and prints the footer', () => {
    const { files, text } = filesOf([fullRow('Ana'), fullRow('Luis')]);
    const sheet = text('xl/worksheets/sheet1.xml');

    expect(sheet).toContain('<pane ySplit="4" topLeftCell="A5"');
    expect(sheet).toContain('<autoFilter ref="A4:G6"/>');
    expect(sheet).toContain('<col min="1" max="1" width="30"');
    expect(sheet).toContain(
      '&amp;LAna &amp;&amp; Co&amp;RPágina &amp;P de &amp;N',
    );
    expect(files['xl/media/image1.png']).toBeDefined();
    expect(text('xl/workbook.xml')).toContain('_xlnm.Print_Titles');
  });

  it('continues on a new sheet with its own heading and logo', () => {
    const { result, text } = filesOf([fullRow('Ana'), fullRow('Luis')], 1);

    expect(result.rowCount).toBe(2);
    expect(text('xl/worksheets/sheet2.xml')).toContain('Luis');
    expect(text('xl/worksheets/sheet2.xml')).toContain('Filtros:');
    expect(text('xl/workbook.xml')).toContain('name="Parte 2"');
    expect(text('xl/worksheets/_rels/sheet2.xml.rels')).toContain(
      'drawing2.xml',
    );
    expect(text('[Content_Types].xml')).toContain('/xl/drawings/drawing2.xml');
  });

  it('names columns past Z as Excel does', () => {
    const wide: WorkbookColumn[] = Array.from({ length: 28 }, (_, i) => ({
      header: `C${i}`,
      type: WorkbookColumnType.TEXT,
    }));
    const book = institutionalWorkbook(HEADING, wide);
    book.add(Array<string>(28).fill('x'));
    const sheet = strFromU8(
      unzipSync(book.finish().bytes)['xl/worksheets/sheet1.xml'] ??
        new Uint8Array(),
    );

    expect(sheet).toContain('r="AB5"');
    expect(sheet).toContain('<autoFilter ref="A4:AB5"/>');
  });

  it('rejects a row with a different number of columns', () => {
    const book = institutionalWorkbook(HEADING, COLUMNS);
    expect(() => book.add(['only one'])).toThrow(
      'Invalid worksheet dimensions.',
    );
  });

  it('rejects a value that is neither text, number nor date', () => {
    const book = institutionalWorkbook(HEADING, COLUMNS);
    expect(() => book.add([{}, null, null, null, null, null, null])).toThrow(
      'Invalid report cell.',
    );
  });
});

describe('filtersText', () => {
  it('says so when there are no filters', () => {
    expect(filtersText([])).toBe(
      'Sin filtros: todos los registros a tu alcance',
    );
  });

  it('joins the filters with their labels', () => {
    expect(
      filtersText([
        { label: 'Periodo', value: '2026-1' },
        { label: 'Sexo', value: 'Femenino' },
      ]),
    ).toBe('Periodo: 2026-1 · Sexo: Femenino');
  });
});
