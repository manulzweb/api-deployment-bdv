// cspell:words fflate rels spreadsheetml officedocument openxmlformats inlineStr apos Calibri
import { strToU8, zipSync } from 'fflate';

/** MIME type of an XLSX workbook. */
export const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Excel's own limits: characters of one cell and of a sheet name. */
const MAX_CELL_TEXT_LENGTH = 32_767;
const MAX_SHEET_NAME_LENGTH = 31;

/**
 * Characters that make a spreadsheet read a typed or pasted value as a
 * formula (CSV and formula injection, OWASP).
 */
const FORMULA_TRIGGERS = new Set(['=', '+', '-', '@', '\t', '\r']);

/** Control characters XML 1.0 allows; the rest would corrupt the file. */
const ALLOWED_CONTROL_CODES = new Set([0x09, 0x0a, 0x0d]);
const FIRST_PRINTABLE_CODE = 0x20;
const NON_CHARACTERS = new Set([0xfffe, 0xffff]);
const SHEET_NAME_FORBIDDEN = /[\\/?*[\]:]/g;

const NAMESPACE = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONSHIPS =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_RELATIONSHIPS =
  'http://schemas.openxmlformats.org/package/2006/relationships';

export interface XlsxSheet {
  name: string;
  header: string[];
  rows: string[][];
}

/**
 * Builds a workbook with one sheet of text cells. Every value is stored as
 * an inline string, never as a formula or a number, so documents keep their
 * leading zeros. A value that starts like a formula gets a leading
 * apostrophe, so it stays text even if the sheet is copied or saved as CSV.
 * The whole file is built in memory: callers bound the number of rows.
 */
export function buildXlsx(sheet: XlsxSheet): Uint8Array {
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zipSync({
    '[Content_Types].xml': strToU8(xml + CONTENT_TYPES),
    '_rels/.rels': strToU8(xml + ROOT_RELATIONSHIPS),
    'xl/workbook.xml': strToU8(xml + workbookXml(sheet.name)),
    'xl/_rels/workbook.xml.rels': strToU8(xml + WORKBOOK_RELATIONSHIPS),
    'xl/styles.xml': strToU8(xml + STYLES),
    'xl/worksheets/sheet1.xml': strToU8(
      xml + worksheetXml([sheet.header, ...sheet.rows]),
    ),
  });
}

/** The text a cell stores for `value`: never read as a formula. */
export function toSafeCellText(value: string): string {
  const text = Array.from(value)
    .filter(isXmlCharacter)
    .join('')
    .slice(0, MAX_CELL_TEXT_LENGTH - 1);
  return FORMULA_TRIGGERS.has(text.charAt(0)) ? `'${text}` : text;
}

function isXmlCharacter(character: string): boolean {
  const code = character.codePointAt(0) ?? 0;
  if (NON_CHARACTERS.has(code)) return false;
  return code >= FIRST_PRINTABLE_CODE || ALLOWED_CONTROL_CODES.has(code);
}

function worksheetXml(rows: string[][]): string {
  const body = rows
    .map((cells, rowIndex) => {
      const row = rowIndex + 1;
      const xmlCells = cells
        .map(
          (value, column) =>
            `<c r="${columnName(column)}${row}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(toSafeCellText(value))}</t></is></c>`,
        )
        .join('');
      return `<row r="${row}">${xmlCells}</row>`;
    })
    .join('');
  return `<worksheet xmlns="${NAMESPACE}"><sheetData>${body}</sheetData></worksheet>`;
}

function workbookXml(name: string): string {
  const sheetName = escapeXml(
    name.replace(SHEET_NAME_FORBIDDEN, ' ').slice(0, MAX_SHEET_NAME_LENGTH),
  );
  return `<workbook xmlns="${NAMESPACE}" xmlns:r="${RELATIONSHIPS}"><sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
}

/** A, B, …, Z, AA, AB… for a zero-based column index. */
export function columnName(index: number): string {
  const letter = String.fromCodePoint(65 + (index % 26));
  return index < 26 ? letter : columnName(Math.floor(index / 26) - 1) + letter;
}

export function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

const CONTENT_TYPES =
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
  '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
  '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
  '</Types>';

const ROOT_RELATIONSHIPS =
  `<Relationships xmlns="${PACKAGE_RELATIONSHIPS}">` +
  `<Relationship Id="rId1" Type="${RELATIONSHIPS}/officeDocument" Target="xl/workbook.xml"/>` +
  '</Relationships>';

const WORKBOOK_RELATIONSHIPS =
  `<Relationships xmlns="${PACKAGE_RELATIONSHIPS}">` +
  `<Relationship Id="rId1" Type="${RELATIONSHIPS}/worksheet" Target="worksheets/sheet1.xml"/>` +
  `<Relationship Id="rId2" Type="${RELATIONSHIPS}/styles" Target="styles.xml"/>` +
  '</Relationships>';

const STYLES =
  `<styleSheet xmlns="${NAMESPACE}">` +
  '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="1"><fill><patternFill patternType="none"/></fill></fills>' +
  '<borders count="1"><border/></borders>' +
  '<cellStyleXfs count="1"><xf/></cellStyleXfs>' +
  '<cellXfs count="1"><xf/></cellXfs>' +
  '</styleSheet>';
