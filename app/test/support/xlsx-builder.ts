// cspell:words fflate Zippable rels openxmlformats officedocument spreadsheetml
import { Zip, ZipDeflate, strToU8, zipSync, type Zippable } from 'fflate';

/** Cell written by {@link buildXlsx}; null leaves the cell empty. */
export type CellInput =
  | string
  | number
  | boolean
  | null
  | { formula: string; cached: number }
  | { inline: string }
  | { error: string };

export interface WorkbookOptions {
  /** Rows from row 1. A row given as `{ at, cells }` keeps that row number. */
  rows: Array<CellInput[] | { at: number; cells: CellInput[] }>;
  date1904?: boolean;
  /** Extra or replaced parts of the ZIP, such as `xl/vbaProject.bin`. */
  parts?: Record<string, string | Uint8Array>;
  /** Target of the first sheet in `xl/_rels/workbook.xml.rels`. */
  sheetTarget?: string;
  sheetTargetMode?: 'External';
  /**
   * Streams the ZIP with data descriptors after each entry, as LibreOffice
   * writes it, instead of sizes in the local headers.
   */
  streaming?: boolean;
  /** Writes this part twice (only with `streaming`). */
  repeatPart?: string;
}

const escapeXml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const columnLetter = (index: number): string =>
  index < 26
    ? String.fromCharCode(65 + index)
    : columnLetter(Math.floor(index / 26) - 1) +
      String.fromCharCode(65 + (index % 26));

/**
 * Writes a real SpreadsheetML (XLSX) package with synthetic data, so tests
 * exercise the actual workbook reader instead of mocked rows. Text cells use
 * the shared string table, as Excel does.
 */
export function buildXlsx(options: WorkbookOptions): Uint8Array {
  const sharedStrings: string[] = [];
  const sheetRows = options.rows.map((row, index) => {
    const { at, cells } = Array.isArray(row)
      ? { at: index + 1, cells: row }
      : row;
    const xmlCells = cells
      .map((cell, column) =>
        writeCell(cell, `${columnLetter(column)}${at}`, sharedStrings),
      )
      .join('');
    return `<row r="${at}">${xmlCells}</row>`;
  });

  const files: Zippable = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr${options.date1904 ? ' date1904="1"' : ''}/><sheets><sheet name="Beneficiaries" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${options.sheetTarget ?? 'worksheets/sheet1.xml'}"${options.sheetTargetMode ? ` TargetMode="${options.sheetTargetMode}"` : ''}/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows.join('')}</sheetData></worksheet>`,
    ),
    'xl/sharedStrings.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">${sharedStrings.map((text) => `<si><t xml:space="preserve">${escapeXml(text)}</t></si>`).join('')}</sst>`,
    ),
  };

  for (const [name, content] of Object.entries(options.parts ?? {})) {
    files[name] = typeof content === 'string' ? strToU8(content) : content;
  }
  return options.streaming
    ? zipStreaming(files, options.repeatPart)
    : zipSync(files);
}

function zipStreaming(files: Zippable, repeatPart?: string): Uint8Array {
  const chunks: Uint8Array[] = [];
  const zip = new Zip((error, data) => {
    if (error) throw error;
    chunks.push(data);
  });
  const add = (name: string, content: Uint8Array) => {
    const entry = new ZipDeflate(name, { level: 6 });
    zip.add(entry);
    entry.push(content, true);
  };
  for (const [name, content] of Object.entries(files)) {
    if (!(content instanceof Uint8Array)) continue;
    add(name, content);
    if (name === repeatPart) add(name, content);
  }
  zip.end();

  const result = new Uint8Array(chunks.reduce((size, c) => size + c.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

function writeCell(
  cell: CellInput,
  ref: string,
  sharedStrings: string[],
): string {
  if (cell === null) return '';
  if (typeof cell === 'string') {
    sharedStrings.push(cell);
    return `<c r="${ref}" t="s"><v>${sharedStrings.length - 1}</v></c>`;
  }
  if (typeof cell === 'number') return `<c r="${ref}"><v>${cell}</v></c>`;
  if (typeof cell === 'boolean') {
    return `<c r="${ref}" t="b"><v>${cell ? 1 : 0}</v></c>`;
  }
  if ('formula' in cell) {
    return `<c r="${ref}"><f>${escapeXml(cell.formula)}</f><v>${cell.cached}</v></c>`;
  }
  if ('inline' in cell) {
    return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(cell.inline)}</t></is></c>`;
  }
  return `<c r="${ref}" t="e"><v>${escapeXml(cell.error)}</v></c>`;
}
