// cspell:words fflate rels ondata
import { Unzip, UnzipInflate, strFromU8, type UnzipFile } from 'fflate';
import type { ImportLimits } from './import-template.js';
import { WorkbookFormatError } from './workbook-format.error.js';
import { scanXml, type XmlHandlers } from './xml-scanner.js';

/**
 * Value of one non-empty cell. `unsupported` covers error cells and value
 * types the import does not accept (dates stored as text, formula results
 * without a formula…); `formula` is never evaluated.
 */
export type CellValue =
  | { kind: 'text'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'unsupported' }
  | { kind: 'formula' };

/** A worksheet row with at least one value. Columns start at 0 (A). */
export interface WorksheetRow {
  rowNumber: number;
  cells: ReadonlyMap<number, CellValue>;
}

export interface Worksheet {
  rows: WorksheetRow[];
  /** Dates count from 1904 instead of 1900 (old Mac workbooks). */
  date1904: boolean;
}

const WORKBOOK_PART = 'xl/workbook.xml';
const WORKBOOK_RELATIONS_PART = 'xl/_rels/workbook.xml.rels';
const SHARED_STRINGS_PART = 'xl/sharedStrings.xml';
const MACROS_PART = 'xl/vbaProject.bin';
const WORKSHEET_PART = /^xl\/worksheets\/[A-Za-z0-9_-]+\.xml$/;
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
const NOT_A_WORKBOOK = 'The file is not a valid XLSX workbook.';
const INVALID_SHEET = 'The first worksheet has an invalid structure.';

/**
 * fflate inflates each pushed chunk into a single buffer before reporting it,
 * so the file is fed in small chunks: even at the maximum deflate ratio
 * (about 1032:1) one step stays near 4 MiB and the limit is checked between
 * steps instead of after inflating a whole part.
 */
const UNZIP_CHUNK_BYTES = 4096;

/** Last row and column Excel can address (XFD1048576). */
const MAX_EXCEL_ROW = 1_048_576;
const CELL_REFERENCE = /^([A-Z]{1,3})([1-9][0-9]{0,6})$/;

/**
 * Reads the first worksheet of an XLSX file without trusting its metadata:
 * it checks the size, inflates only the parts it needs while counting the
 * real bytes (zip bombs), requires well-formed and consistent XML, never
 * follows external links and never evaluates formulas or macros. Paths
 * inside the ZIP are matched, never opened.
 */
export function readFirstWorksheet(
  file: Uint8Array,
  limits: ImportLimits,
): Worksheet {
  assertLooksLikeZip(file, limits);
  const parts = extractParts(file, limits);

  const workbook = requirePart(parts, WORKBOOK_PART);
  const sheetPath = resolveFirstSheetPath(
    workbook,
    requirePart(parts, WORKBOOK_RELATIONS_PART),
  );
  const sharedStrings = readSharedStrings(
    parts.get(SHARED_STRINGS_PART),
    limits,
  );
  const rows = new SheetReader(sharedStrings, limits).read(
    requirePart(parts, sheetPath),
  );

  return { rows, date1904: readsDate1904(workbook) };
}

function assertLooksLikeZip(file: Uint8Array, limits: ImportLimits): void {
  if (file.byteLength === 0) {
    throw new WorkbookFormatError('The file is empty.');
  }
  if (file.byteLength > limits.maxFileBytes) {
    throw new WorkbookFormatError(
      `The file exceeds the maximum size of ${limits.maxFileBytes} bytes.`,
    );
  }
  if (!ZIP_SIGNATURE.every((byte, index) => file[index] === byte)) {
    throw new WorkbookFormatError(NOT_A_WORKBOOK);
  }
}

/**
 * Inflates the workbook, relationship, shared string and worksheet parts.
 * Every other entry (styles, images, external links…) is skipped unread.
 */
function extractParts(
  file: Uint8Array,
  limits: ImportLimits,
): Map<string, string> {
  const extraction = new PartExtraction(limits);
  const unzip = new Unzip((entry) => {
    extraction.accept(entry);
  });
  unzip.register(UnzipInflate);

  try {
    for (
      let offset = 0;
      offset < file.byteLength && !extraction.failed;
      offset += UNZIP_CHUNK_BYTES
    ) {
      const end = Math.min(offset + UNZIP_CHUNK_BYTES, file.byteLength);
      unzip.push(file.subarray(offset, end), end === file.byteLength);
    }
  } catch {
    // fflate reports a corrupt container by throwing; its message is internal.
    throw new WorkbookFormatError(NOT_A_WORKBOOK);
  }
  return extraction.finish();
}

class PartExtraction {
  private readonly names = new Set<string>();
  private readonly chunks = new Map<string, Uint8Array[]>();
  private readonly finished = new Set<string>();
  private inflatedBytes = 0;
  private failure: WorkbookFormatError | null = null;

  constructor(private readonly limits: ImportLimits) {}

  get failed(): boolean {
    return this.failure !== null;
  }

  accept(entry: UnzipFile): void {
    this.checkEntry(entry.name);
    if (this.failure || !isWantedPart(entry.name)) return;

    const name = entry.name;
    this.chunks.set(name, []);
    entry.ondata = (error, data, final) => {
      if (error) {
        this.fail(NOT_A_WORKBOOK);
        return;
      }
      this.inflatedBytes += data.byteLength;
      if (this.inflatedBytes > this.limits.maxUncompressedBytes) {
        entry.terminate();
        this.fail('The workbook is too large once uncompressed.');
        return;
      }
      this.chunks.get(name)?.push(data);
      if (final) this.finished.add(name);
    };
    entry.start();
  }

  /** Every started part must be complete: a truncated one is rejected. */
  finish(): Map<string, string> {
    if (this.failure) throw this.failure;

    const parts = new Map<string, string>();
    for (const [name, chunks] of this.chunks) {
      if (!this.finished.has(name))
        throw new WorkbookFormatError(NOT_A_WORKBOOK);
      parts.set(name, strFromU8(concat(chunks)));
    }
    return parts;
  }

  private checkEntry(name: string): void {
    if (this.names.has(name)) {
      this.fail('The workbook contains repeated parts.');
    }
    this.names.add(name);
    if (this.names.size > this.limits.maxZipEntries) {
      this.fail('The workbook contains too many parts.');
    }
    if (name === MACROS_PART) {
      this.fail('Macro-enabled workbooks are not supported.');
    }
  }

  /** Keeps the first failure; later callbacks of fflate are ignored. */
  private fail(message: string): void {
    this.failure ??= new WorkbookFormatError(message);
  }
}

function isWantedPart(name: string): boolean {
  return (
    name === WORKBOOK_PART ||
    name === WORKBOOK_RELATIONS_PART ||
    name === SHARED_STRINGS_PART ||
    WORKSHEET_PART.test(name)
  );
}

function requirePart(parts: Map<string, string>, name: string): string {
  const part = parts.get(name);
  if (part === undefined) throw new WorkbookFormatError(NOT_A_WORKBOOK);
  return part;
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

/** Scans a part whose root element must be `root`. */
function scanPart(xml: string, root: string, handlers: XmlHandlers): void {
  let first = true;
  scanXml(xml, {
    ...handlers,
    open(name, attributes) {
      if (first && name !== root) throw new WorkbookFormatError(NOT_A_WORKBOOK);
      first = false;
      handlers.open?.(name, attributes);
    },
  });
}

/** Path of the first `<sheet>` of the workbook, inside `xl/worksheets/`. */
function resolveFirstSheetPath(workbook: string, relations: string): string {
  const relationId = findFirstSheetRelationId(workbook);
  const targets: Array<string | undefined> = [];

  scanPart(relations, 'Relationships', {
    open(name, attributes) {
      if (name !== 'Relationship' || attributes['Id'] !== relationId) return;
      if (attributes['TargetMode'] === 'External') {
        throw new WorkbookFormatError(
          'The first worksheet cannot be an external link.',
        );
      }
      targets.push(attributes['Target']);
    },
  });
  if (targets.length !== 1) throw new WorkbookFormatError(NOT_A_WORKBOOK);
  return toSheetPath(targets[0]);
}

/**
 * Only `<workbook><sheets><sheet>` counts: an element of the same local name
 * elsewhere, such as inside an `extLst` extension, does not pick the sheet.
 */
function findFirstSheetRelationId(workbook: string): string {
  const relationIds: Array<string | null> = [];
  scanWorkbookElements(workbook, (path, attributes) => {
    if (samePath(path, ['workbook', 'sheets', 'sheet']))
      relationIds.push(attributeByLocalName(attributes, 'id'));
  });

  const first = relationIds[0];
  if (relationIds.length === 0) {
    throw new WorkbookFormatError('The workbook has no worksheet.');
  }
  if (!first) throw new WorkbookFormatError(NOT_A_WORKBOOK);
  return first;
}

/** Only `xl/worksheets/<name>.xml` is accepted: no `..`, no other folder. */
function toSheetPath(target: string | undefined): string {
  if (target === undefined) throw new WorkbookFormatError(NOT_A_WORKBOOK);
  const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  if (!WORKSHEET_PART.test(path)) throw new WorkbookFormatError(NOT_A_WORKBOOK);
  return path;
}

function attributeByLocalName(
  attributes: Readonly<Record<string, string>>,
  wanted: string,
): string | null {
  const key = Object.keys(attributes).find(
    (name) =>
      name.includes(':') && name.slice(name.indexOf(':') + 1) === wanted,
  );
  return key === undefined ? null : (attributes[key] ?? null);
}

/**
 * Only the `workbookPr` right under `<workbook>` holds the date system. Excel
 * also writes an `x15:workbookPr` extension inside `extLst`, whose local name
 * is the same: reading it too would reset `date1904` and shift every date.
 */
function readsDate1904(workbook: string): boolean {
  let date1904 = false;
  scanWorkbookElements(workbook, (path, attributes) => {
    if (samePath(path, ['workbook', 'workbookPr']))
      date1904 = ['1', 'true'].includes(attributes['date1904'] ?? '');
  });
  return date1904;
}

/** Scans `workbook.xml`, giving each element with the local names above it. */
function scanWorkbookElements(
  workbook: string,
  open: (
    path: readonly string[],
    attributes: Readonly<Record<string, string>>,
  ) => void,
): void {
  const path: string[] = [];
  scanPart(workbook, 'workbook', {
    open(name, attributes) {
      path.push(name);
      open(path, attributes);
    },
    close() {
      path.pop();
    },
  });
}

function samePath(path: readonly string[], expected: readonly string[]) {
  return (
    path.length === expected.length &&
    path.every((name, index) => name === expected[index])
  );
}

/** Text of each `<si>`, joining its rich-text runs and skipping phonetic hints. */
function readSharedStrings(
  xml: string | undefined,
  limits: ImportLimits,
): string[] {
  if (xml === undefined) return [];

  const strings: string[] = [];
  let current: string[] | null = null;
  let inText = false;
  let phoneticDepth = 0;

  scanPart(xml, 'sst', {
    open(name) {
      if (name === 'si') current = [];
      if (name === 'rPh') phoneticDepth += 1;
      if (name === 't') inText = true;
    },
    text(text) {
      if (inText && phoneticDepth === 0) current?.push(text);
    },
    close(name) {
      if (name === 't') inText = false;
      if (name === 'rPh') phoneticDepth -= 1;
      if (name !== 'si' || !current) return;

      strings.push(limitText(current.join(''), limits));
      current = null;
      if (strings.length > limits.maxSharedStrings) {
        throw new WorkbookFormatError('The workbook contains too many texts.');
      }
    },
  });
  return strings;
}

function limitText(text: string, limits: ImportLimits): string {
  if (text.length > limits.maxCellTextLength) {
    throw new WorkbookFormatError(
      `A cell exceeds ${limits.maxCellTextLength} characters.`,
    );
  }
  return text;
}

interface RawCell {
  column: number;
  type: string;
  value: string;
  hasValue: boolean;
  hasFormula: boolean;
}

/**
 * Reads `<worksheet><sheetData><row><c>` in one pass. Rows and cells must go
 * in ascending order without repeats, and each cell reference must name the
 * row it is in, so the reported row numbers are the ones Excel shows.
 */
class SheetReader {
  private readonly rows: WorksheetRow[] = [];
  private sawSheetData = false;
  private inSheetData = false;
  private inRow = false;
  private rowNumber = 0;
  private lastColumn = -1;
  private cells = new Map<number, CellValue>();
  private cellCount = 0;
  private cell: RawCell | null = null;
  private phoneticDepth = 0;
  private readingValue = false;

  constructor(
    private readonly sharedStrings: readonly string[],
    private readonly limits: ImportLimits,
  ) {}

  read(xml: string): WorksheetRow[] {
    scanPart(xml, 'worksheet', {
      open: (name, attributes) => this.open(name, attributes),
      text: (text) => this.text(text),
      close: (name) => this.close(name),
    });
    if (!this.sawSheetData) throw new WorkbookFormatError(INVALID_SHEET);
    return this.rows;
  }

  private open(name: string, attributes: Readonly<Record<string, string>>) {
    switch (name) {
      case 'sheetData':
        if (this.sawSheetData) throw new WorkbookFormatError(INVALID_SHEET);
        this.sawSheetData = true;
        this.inSheetData = true;
        return;
      case 'row':
        return this.startRow(attributes['r']);
      case 'c':
        return this.startCell(attributes);
      case 'f':
        if (this.cell) this.cell.hasFormula = true;
        return;
      case 'rPh':
        this.phoneticDepth += 1;
        return;
      case 'v':
      case 't':
        this.readingValue = this.cell !== null && this.phoneticDepth === 0;
        return;
    }
  }

  private text(text: string): void {
    if (!this.readingValue || !this.cell) return;
    this.cell.value = limitText(this.cell.value + text, this.limits);
    this.cell.hasValue = true;
  }

  private close(name: string): void {
    switch (name) {
      case 'sheetData':
        this.inSheetData = false;
        return;
      case 'v':
      case 't':
        this.readingValue = false;
        return;
      case 'rPh':
        this.phoneticDepth -= 1;
        return;
      case 'c':
        return this.finishCell();
      case 'row':
        return this.finishRow();
    }
  }

  private startRow(reference: string | undefined): void {
    if (!this.inSheetData || this.inRow) {
      throw new WorkbookFormatError(INVALID_SHEET);
    }
    const number =
      reference === undefined ? this.rowNumber + 1 : parseRowNumber(reference);
    if (number <= this.rowNumber || number > MAX_EXCEL_ROW) {
      throw new WorkbookFormatError(
        'The first worksheet has repeated or unordered rows.',
      );
    }
    this.inRow = true;
    this.rowNumber = number;
    this.lastColumn = -1;
    this.cells = new Map();
  }

  private startCell(attributes: Readonly<Record<string, string>>): void {
    if (!this.inRow || this.cell) throw new WorkbookFormatError(INVALID_SHEET);
    this.cellCount += 1;
    if (this.cellCount > this.limits.maxCells) {
      throw new WorkbookFormatError('The workbook contains too many cells.');
    }

    const column = this.columnOf(attributes['r']);
    this.lastColumn = column;
    this.cell = {
      column,
      type: attributes['t'] ?? 'n',
      value: '',
      hasValue: false,
      hasFormula: false,
    };
  }

  /** Column of the cell, checked against its row, order and the limit. */
  private columnOf(reference: string | undefined): number {
    const column =
      reference === undefined
        ? this.lastColumn + 1
        : parseCellReference(reference, this.rowNumber);
    if (column <= this.lastColumn) {
      throw new WorkbookFormatError(
        'The first worksheet has repeated or unordered cells.',
      );
    }
    if (column >= this.limits.maxColumns) {
      throw new WorkbookFormatError(
        `The workbook uses more than ${this.limits.maxColumns} columns.`,
      );
    }
    return column;
  }

  private finishCell(): void {
    if (!this.cell) return;
    const value = toCellValue(this.cell, this.sharedStrings);
    if (value) this.cells.set(this.cell.column, value);
    this.cell = null;
  }

  private finishRow(): void {
    this.inRow = false;
    if (this.cells.size === 0) return;

    this.rows.push({ rowNumber: this.rowNumber, cells: this.cells });
    if (this.rows.length > this.limits.maxDataRows + 1) {
      throw new WorkbookFormatError(
        `The workbook exceeds the maximum of ${this.limits.maxDataRows} data rows.`,
      );
    }
  }
}

function parseRowNumber(reference: string): number {
  if (!/^[1-9][0-9]{0,6}$/.test(reference)) {
    throw new WorkbookFormatError(INVALID_SHEET);
  }
  return Number(reference);
}

/** `C7` in row 7 → 2. A reference to another row is inconsistent. */
function parseCellReference(reference: string, rowNumber: number): number {
  const [, letters, row] = CELL_REFERENCE.exec(reference) ?? [];
  if (letters === undefined || Number(row) !== rowNumber) {
    throw new WorkbookFormatError(INVALID_SHEET);
  }
  return (
    letters
      .split('')
      .reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1
  );
}

function toCellValue(
  cell: RawCell,
  sharedStrings: readonly string[],
): CellValue | null {
  if (cell.hasFormula) return { kind: 'formula' };
  if (!cell.hasValue) return null;

  switch (cell.type) {
    case 's':
      return sharedString(cell.value, sharedStrings);
    case 'inlineStr':
      return { kind: 'text', value: cell.value };
    case 'b':
      return toBoolean(cell.value);
    case 'n':
      return toNumber(cell.value);
    default:
      // 'e' (error), 'str' without a formula, 'd' and unknown types.
      return { kind: 'unsupported' };
  }
}

function sharedString(
  index: string,
  sharedStrings: readonly string[],
): CellValue {
  const value = /^[0-9]{1,9}$/.test(index)
    ? sharedStrings[Number(index)]
    : undefined;
  if (value === undefined) throw new WorkbookFormatError(NOT_A_WORKBOOK);
  return { kind: 'text', value };
}

function toBoolean(raw: string): CellValue {
  if (raw === '1') return { kind: 'boolean', value: true };
  if (raw === '0') return { kind: 'boolean', value: false };
  return { kind: 'unsupported' };
}

function toNumber(raw: string): CellValue {
  const value = Number(raw);
  return raw.trim() === '' || !Number.isFinite(value)
    ? { kind: 'unsupported' }
    : { kind: 'number', value };
}
