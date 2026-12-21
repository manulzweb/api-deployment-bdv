// cspell:words fflate
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ReportType } from '../../../common/enums/index.js';
import { workbook } from './workbook.js';

const GRADES_COLUMNS = 21;

function rowOf(first: string): unknown[] {
  return [first, ...Array<null>(GRADES_COLUMNS - 1).fill(null)];
}

describe('workbook', () => {
  it('continues on a new sheet without dropping rows or reading formulas', () => {
    const book = workbook({ reportType: ReportType.GRADES }, 'Admin', 1);
    book.add(rowOf('=first'));
    book.add(rowOf('second'));

    const result = book.finish();
    const files = unzipSync(result.bytes);

    expect(result.count).toBe(2);
    expect(strFromU8(files['xl/worksheets/sheet1.xml'])).toContain("'=first");
    expect(strFromU8(files['xl/worksheets/sheet2.xml'])).toContain('second');
    expect(strFromU8(files['xl/workbook.xml'])).toContain('sheetId="2"');
  });

  it('embeds the logo and prints the requester and page in the footer', () => {
    const book = workbook({ reportType: ReportType.GRADES }, 'Ana Pérez');
    book.add(rowOf('row'));

    const files = unzipSync(book.finish().bytes);
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);

    expect(files['xl/media/image1.png']).toBeDefined();
    expect(sheet).toContain('Ana Pérez');
    expect(sheet).toContain('&amp;P / &amp;N');
    expect(sheet).toContain('<autoFilter ref="A3:U4"/>');
  });

  it('rejects a row with a different number of columns', () => {
    const book = workbook({ reportType: ReportType.GRADES }, 'Admin');

    expect(() => book.add(['only one'])).toThrow(
      'Invalid worksheet dimensions.',
    );
  });

  it('writes dates as Excel serial numbers and attendance as a percentage', () => {
    const book = workbook({ reportType: ReportType.COMPLIANCE }, 'Admin');
    const row: unknown[] = Array<null>(GRADES_COLUMNS).fill(null);
    row[11] = 0.95; // Asistencia
    row[12] = '2026-12-18'; // Fecha de seguimiento
    book.add(row);

    const sheet = strFromU8(
      unzipSync(book.finish().bytes)['xl/worksheets/sheet1.xml'],
    );

    expect(sheet).toContain('<c s="2"><v>0.95</v></c>');
    expect(sheet).toContain('<c s="4"><v>46374</v></c>');
  });
});
