// cspell:words fflate rels spreadsheetml officedocument openxmlformats inlineStr drawingml prst autofilter Calibri
// cspell:ignore alcaldia numFmt numFmts numFmtId fontId fillId borderId cellXfs cellStyleXfs autoFilter sheetData sheetView sheetViews ySplit topLeftCell activePane activeCell sqref customWidth oddFooter headerFooter pageSetup spreadsheetDrawing oneCellAnchor cNvPr nvPicPr cNvPicPr blipFill spPr prstGeom avLst colOff rowOff fillRect clientData patternFill patternType fgColor definedName definedNames localSheetId xlnm wrapText
import { readFileSync } from 'node:fs';
import { strToU8 } from 'fflate';
import { WorkbookColumnType } from '../enums/index.js';
import { columnName, escapeXml, toSafeCellText } from './xlsx-writer.js';
import { ZipWriter, type ZipEntryStream } from './zip-writer.js';

/** One column of an institutional workbook. */
export interface WorkbookColumn {
  header: string;
  type: WorkbookColumnType;
  /** Width in characters; DEFAULT_COLUMN_WIDTH when left out. */
  width?: number;
  /** Text shown for a stored code, such as `PASSED` → `Aprobado`. */
  labels?: Readonly<Record<string, string>>;
}

/** A filter applied to the data, as a reader of the sheet sees it. */
export interface WorkbookFilter {
  label: string;
  value: string;
}

/** What the heading of every sheet shows (CA-2 of BDV-020). */
export interface WorkbookHeading {
  /** Name of the report, such as `Notas`; also the name of the first sheet. */
  title: string;
  filters: WorkbookFilter[];
  /** Who asked for the file: shown in the heading and in the footer. */
  requester: string;
  generatedAt: Date;
}

/** Adds rows one by one and closes the file. */
export interface InstitutionalWorkbook {
  add(row: readonly unknown[]): void;
  finish(): { rowCount: number; bytes: Uint8Array };
}

/** Title, generation, filters and column names come before the data. */
const HEADING_ROWS = 4;
const HEADER_ROW = HEADING_ROWS;
/** Excel's own limit of rows in one sheet. */
const EXCEL_MAX_ROWS = 1_048_576;
/** Data rows that fit in one sheet under the heading. */
export const WORKBOOK_SHEET_MAX_ROWS = EXCEL_MAX_ROWS - HEADING_ROWS;
const DEFAULT_COLUMN_WIDTH = 18;
const MAX_SHEET_NAME_LENGTH = 31;
const SHEET_NAME_FORBIDDEN = /[\\/?*[\]:]/g;

const INSTITUTION = 'Beca de tu Vida';
const NO_FILTERS = 'Sin filtros: todos los registros a tu alcance';
const COLOMBIA = 'America/Bogota';

/** Days between Excel's day zero (1899-12-30) and 1970-01-01. */
const EXCEL_EPOCH_OFFSET_DAYS = 25_569;
const MS_PER_DAY = 86_400_000;
const ISO_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

const GENERATED_AT = new Intl.DateTimeFormat('es-CO', {
  timeZone: COLOMBIA,
  dateStyle: 'long',
  timeStyle: 'short',
});
/** `2027-03-10 10:30:00`: the wall clock of Colombia, read back as UTC. */
const COLOMBIA_WALL_CLOCK = new Intl.DateTimeFormat('sv-SE', {
  timeZone: COLOMBIA,
  dateStyle: 'short',
  timeStyle: 'medium',
});

/** Index of each style in `cellXfs` (see STYLES). */
const STYLE = {
  DEFAULT: 0,
  TITLE: 1,
  META: 2,
  HEADER: 3,
  INTEGER: 4,
  DECIMAL: 5,
  PERCENT: 6,
  DATE: 7,
  DATE_TIME: 8,
} as const;
type Style = (typeof STYLE)[keyof typeof STYLE];

const NUMBER_STYLES: Partial<Record<WorkbookColumnType, Style>> = {
  [WorkbookColumnType.INTEGER]: STYLE.INTEGER,
  [WorkbookColumnType.DECIMAL]: STYLE.DECIMAL,
  [WorkbookColumnType.PERCENT]: STYLE.PERCENT,
};

const NAMESPACE = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OPEN_XML = 'http://schemas.openxmlformats.org';
const RELATIONSHIPS = `${OPEN_XML}/officeDocument/2006/relationships`;
const PACKAGE_RELATIONSHIPS = `${OPEN_XML}/package/2006/relationships`;
const DRAWING = `${OPEN_XML}/drawingml/2006`;
const XML_DECLARATION =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

/** The logo of the Alcaldía, read once. */
const LOGO = readFileSync(
  new URL('../../images/logo_alcaldia.png', import.meta.url),
);

/**
 * Builds the institutional workbook of every export: logo, title, date of
 * generation, filters applied, styled column names, typed cells, frozen
 * heading, autofilter and a footer with the requester and the page (CA-2 of
 * BDV-020). Rows are compressed as they arrive, so only the compressed file
 * stays in memory; the package opens in Excel and LibreOffice. A sheet
 * that reaches `sheetMaxRows` continues on a new one with the same heading.
 * Text never becomes a formula (OWASP).
 */
export function institutionalWorkbook(
  heading: WorkbookHeading,
  columns: readonly WorkbookColumn[],
  sheetMaxRows = WORKBOOK_SHEET_MAX_ROWS,
): InstitutionalWorkbook {
  const zip = new ZipWriter();
  const sheetNames: string[] = [];
  const state: { sheet: ZipEntryStream; used: number; rowCount: number } = {
    sheet: zip.open(sheetPath(1)),
    used: 0,
    rowCount: 0,
  };
  const open = (): void => {
    sheetNames.push(sheetNameOf(heading.title, sheetNames.length + 1));
    state.sheet.push(strToU8(sheetStart(heading, columns)));
  };
  const close = (): void => {
    state.sheet.push(strToU8(sheetEnd(heading, columns, state.used)));
    state.sheet.end();
  };
  open();

  return {
    add(row) {
      if (row.length !== columns.length) {
        throw new Error('Invalid worksheet dimensions.');
      }
      if (state.used === sheetMaxRows) {
        close();
        state.sheet = zip.open(sheetPath(sheetNames.length + 1));
        state.used = 0;
        open();
      }
      state.used += 1;
      state.rowCount += 1;
      const rowNumber = HEADING_ROWS + state.used;
      state.sheet.push(strToU8(rowXml(rowNumber, row, columns)));
    },
    finish() {
      close();
      for (const [path, content] of packageFiles(sheetNames)) {
        zip.add(path, content);
      }
      return { rowCount: state.rowCount, bytes: zip.finish() };
    },
  };
}

/** The filters as the heading shows them: `Periodo: 2026-1 · Sexo: Femenino`. */
export function filtersText(filters: readonly WorkbookFilter[]): string {
  if (filters.length === 0) return NO_FILTERS;
  return filters.map(({ label, value }) => `${label}: ${value}`).join(' · ');
}

function sheetPath(index: number): string {
  return `xl/worksheets/sheet${index}.xml`;
}

function sheetNameOf(title: string, index: number): string {
  const name = index === 1 ? title : `Parte ${index}`;
  return name
    .replace(SHEET_NAME_FORBIDDEN, ' ')
    .slice(0, MAX_SHEET_NAME_LENGTH);
}

function sheetStart(
  heading: WorkbookHeading,
  columns: readonly WorkbookColumn[],
): string {
  const cols = columns
    .map(
      (column, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${column.width ?? DEFAULT_COLUMN_WIDTH}" customWidth="1"/>`,
    )
    .join('');
  const firstData = `A${HEADER_ROW + 1}`;
  const generated = `Generado el ${GENERATED_AT.format(heading.generatedAt)} por ${heading.requester}`;
  // Column A is left for the logo, so the heading starts in column B.
  return (
    XML_DECLARATION +
    `<worksheet xmlns="${NAMESPACE}" xmlns:r="${RELATIONSHIPS}">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${HEADER_ROW}" topLeftCell="${firstData}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="${firstData}" sqref="${firstData}"/></sheetView></sheetViews>` +
    `<cols>${cols}</cols><sheetData>` +
    `<row r="1" ht="24" customHeight="1">${textCell('B1', `${INSTITUTION} — ${heading.title}`, STYLE.TITLE)}</row>` +
    `<row r="2">${textCell('B2', generated, STYLE.META)}</row>` +
    `<row r="3">${textCell('B3', `Filtros: ${filtersText(heading.filters)}`, STYLE.META)}</row>` +
    `<row r="${HEADER_ROW}" ht="30" customHeight="1">${columns
      .map((column, index) =>
        textCell(
          `${columnName(index)}${HEADER_ROW}`,
          column.header,
          STYLE.HEADER,
        ),
      )
      .join('')}</row>`
  );
}

function sheetEnd(
  heading: WorkbookHeading,
  columns: readonly WorkbookColumn[],
  used: number,
): string {
  const lastColumn = columnName(columns.length - 1);
  // `&` starts a code in a header or footer: a literal one is written twice.
  const requester = escapeXml(heading.requester.replaceAll('&', '&&'));
  return (
    `</sheetData><autoFilter ref="A${HEADER_ROW}:${lastColumn}${HEADER_ROW + used}"/>` +
    '<pageSetup orientation="landscape"/>' +
    `<headerFooter><oddFooter>&amp;L${requester}&amp;RPágina &amp;P de &amp;N</oddFooter></headerFooter>` +
    '<drawing r:id="rId1"/></worksheet>'
  );
}

function rowXml(
  rowNumber: number,
  row: readonly unknown[],
  columns: readonly WorkbookColumn[],
): string {
  const cells = row
    .map((value, index) =>
      cellXml(`${columnName(index)}${rowNumber}`, value, columns[index]),
    )
    .join('');
  return `<row r="${rowNumber}">${cells}</row>`;
}

/** Empty for null; a number, date or text by the type of the column. */
function cellXml(
  ref: string,
  value: unknown,
  column: WorkbookColumn | undefined,
): string {
  if (value === null || value === undefined || value === '') return '';
  if (!column) throw new Error('Invalid worksheet dimensions.');
  const numberStyle = NUMBER_STYLES[column.type];
  if (numberStyle !== undefined && typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return numberCell(ref, value, numberStyle);
  }
  if (column.type === WorkbookColumnType.DATE) {
    return dateCell(ref, value, STYLE.DATE) ?? anyTextCell(ref, value, column);
  }
  if (column.type === WorkbookColumnType.DATE_TIME) {
    return (
      dateCell(ref, value, STYLE.DATE_TIME) ?? anyTextCell(ref, value, column)
    );
  }
  return anyTextCell(ref, value, column);
}

function anyTextCell(
  ref: string,
  value: unknown,
  column: WorkbookColumn,
): string {
  if (typeof value === 'number') return textCell(ref, String(value));
  if (typeof value !== 'string') throw new Error('Invalid report cell.');
  return textCell(ref, column.labels?.[value] ?? value);
}

function numberCell(ref: string, value: number, style: Style): string {
  return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
}

function textCell(
  ref: string,
  value: string,
  style: Style = STYLE.DEFAULT,
): string {
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(toSafeCellText(value))}</t></is></c>`;
}

/**
 * A date as an Excel serial number. A `Date` is shown at the wall clock of
 * Colombia; a `YYYY-MM-DD[ HH:MM[:SS]]` text is already local. Anything
 * else returns undefined and is written as text.
 */
function dateCell(
  ref: string,
  value: unknown,
  style: Style,
): string | undefined {
  const text =
    value instanceof Date ? COLOMBIA_WALL_CLOCK.format(value) : value;
  if (typeof text !== 'string') return undefined;
  const match = ISO_DATE_TIME.exec(text);
  if (!match) return undefined;
  const [, year, month, day, hours, minutes, seconds] = match;
  const utc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hours ?? 0),
    Number(minutes ?? 0),
    Number(seconds ?? 0),
  );
  return numberCell(ref, utc / MS_PER_DAY + EXCEL_EPOCH_OFFSET_DAYS, style);
}

/** Every part of the package but the sheets, once their number is known. */
function packageFiles(sheetNames: readonly string[]): [string, Uint8Array][] {
  const xml = (body: string) => strToU8(XML_DECLARATION + body);
  const files: [string, Uint8Array][] = [
    ['[Content_Types].xml', xml(contentTypes(sheetNames.length))],
    ['_rels/.rels', xml(ROOT_RELATIONSHIPS)],
    ['xl/workbook.xml', xml(workbookXml(sheetNames))],
    ['xl/_rels/workbook.xml.rels', xml(workbookRelationships(sheetNames))],
    ['xl/styles.xml', xml(STYLES)],
    ['xl/media/image1.png', LOGO],
  ];
  sheetNames.forEach((_, position) => {
    const index = position + 1;
    files.push(
      [
        `xl/worksheets/_rels/sheet${index}.xml.rels`,
        xml(relationship('drawing', `../drawings/drawing${index}.xml`)),
      ],
      [`xl/drawings/drawing${index}.xml`, xml(LOGO_DRAWING)],
      [
        `xl/drawings/_rels/drawing${index}.xml.rels`,
        xml(relationship('image', '../media/image1.png')),
      ],
    );
  });
  return files;
}

function relationship(type: string, target: string): string {
  return `<Relationships xmlns="${PACKAGE_RELATIONSHIPS}"><Relationship Id="rId1" Type="${RELATIONSHIPS}/${type}" Target="${target}"/></Relationships>`;
}

function contentTypes(sheets: number): string {
  const parts = Array.from({ length: sheets }, (_, position) => {
    const index = position + 1;
    return (
      `<Override PartName="/xl/worksheets/sheet${index}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
      `<Override PartName="/xl/drawings/drawing${index}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`
    );
  }).join('');
  return (
    `<Types xmlns="${OPEN_XML}/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Default Extension="png" ContentType="image/png"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    `${parts}</Types>`
  );
}

/** The sheets, with the column names repeated on every printed page. */
function workbookXml(sheetNames: readonly string[]): string {
  const sheets = sheetNames
    .map(
      (name, position) =>
        `<sheet name="${escapeXml(name)}" sheetId="${position + 1}" r:id="rId${position + 1}"/>`,
    )
    .join('');
  const printTitles = sheetNames
    .map(
      (name, position) =>
        `<definedName name="_xlnm.Print_Titles" localSheetId="${position}">${escapeXml(`'${name.replaceAll("'", "''")}'!$${HEADER_ROW}:$${HEADER_ROW}`)}</definedName>`,
    )
    .join('');
  return `<workbook xmlns="${NAMESPACE}" xmlns:r="${RELATIONSHIPS}"><sheets>${sheets}</sheets><definedNames>${printTitles}</definedNames></workbook>`;
}

function workbookRelationships(sheetNames: readonly string[]): string {
  const sheets = sheetNames
    .map(
      (_, position) =>
        `<Relationship Id="rId${position + 1}" Type="${RELATIONSHIPS}/worksheet" Target="worksheets/sheet${position + 1}.xml"/>`,
    )
    .join('');
  const styles = `<Relationship Id="rId${sheetNames.length + 1}" Type="${RELATIONSHIPS}/styles" Target="styles.xml"/>`;
  return `<Relationships xmlns="${PACKAGE_RELATIONSHIPS}">${sheets}${styles}</Relationships>`;
}

const ROOT_RELATIONSHIPS =
  `<Relationships xmlns="${PACKAGE_RELATIONSHIPS}">` +
  `<Relationship Id="rId1" Type="${RELATIONSHIPS}/officeDocument" Target="xl/workbook.xml"/>` +
  '</Relationships>';

/** The logo in the top left corner, over column A of the heading. */
const LOGO_DRAWING =
  `<xdr:wsDr xmlns:xdr="${DRAWING}/spreadsheetDrawing" xmlns:a="${DRAWING}/main" xmlns:r="${RELATIONSHIPS}">` +
  '<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>76200</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from><xdr:ext cx="390000" cy="370000"/>' +
  '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Logo"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
  '<xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>';

/** Brand green of the Alcaldía. */
const BRAND = 'FF006962';

const STYLES =
  `<styleSheet xmlns="${NAMESPACE}">` +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm"/></numFmts>' +
  '<fonts count="4">' +
  '<font><sz val="11"/><name val="Calibri"/></font>' +
  `<font><b/><sz val="14"/><color rgb="${BRAND}"/><name val="Calibri"/></font>` +
  '<font><i/><sz val="10"/><color rgb="FF595959"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
  '</fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  `<fill><patternFill patternType="solid"><fgColor rgb="${BRAND}"/></patternFill></fill></fills>` +
  '<borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders>' +
  '<cellStyleXfs count="1"><xf/></cellStyleXfs>' +
  '<cellXfs count="9">' +
  '<xf/>' +
  '<xf fontId="1" applyFont="1"/>' +
  '<xf fontId="2" applyFont="1"/>' +
  '<xf fontId="3" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
  '<xf numFmtId="1" applyNumberFormat="1"/>' +
  '<xf numFmtId="2" applyNumberFormat="1"/>' +
  '<xf numFmtId="10" applyNumberFormat="1"/>' +
  '<xf numFmtId="164" applyNumberFormat="1"/>' +
  '<xf numFmtId="165" applyNumberFormat="1"/>' +
  '</cellXfs>' +
  '</styleSheet>';
