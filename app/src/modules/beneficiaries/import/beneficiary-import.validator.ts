import { fieldName, normalized } from './spanish-template.js';
import type { ImportRejectionDto } from '../dto/beneficiary-import-response.dto.js';
import type { CreateBeneficiaryDto } from '../dto/create-beneficiary.dto.js';
import { importRejectionReasonSchema } from '../schemas/beneficiary-import-response.schema.js';
import { createBeneficiarySchema } from '../schemas/create-beneficiary.schema.js';
import {
  COLUMN_KINDS,
  HEADER_ROW_NUMBER,
  IMPORT_COLUMNS,
  type ColumnKind,
  type ImportColumn,
} from './import-template.js';
import { WorkbookFormatError } from './workbook-format.error.js';
import type { CellValue, Worksheet, WorksheetRow } from './xlsx-reader.js';

/** A problem of one row; `field` is null when it is not about one column. */
type RowError = ImportRejectionDto['errors'][number];

/** A data row that passed the template checks, with its worksheet row number. */
interface ValidRow {
  row: number;
  data: CreateBeneficiaryDto;
}

/**
 * Result of checking a workbook against the template. Valid rows are only
 * valid: whether they can be registered (scope, IES, program, documents
 * already stored) is decided later by the registration rules.
 */
export interface ImportValidation {
  totalRows: number;
  validRows: ValidRow[];
  rejectedRows: ImportRejectionDto[];
}

const { INVALID_ROW, DUPLICATE_IN_FILE } = importRejectionReasonSchema.enum;

const MS_PER_DAY = 86_400_000;
/** Day 0 of Excel's 1900 date system (it counts the nonexistent 1900-02-29). */
const EXCEL_1900_EPOCH = Date.UTC(1899, 11, 30);
const EXCEL_1904_EPOCH = Date.UTC(1904, 0, 1);
/** First 1900 serial after the fake leap day, so earlier days are not trusted. */
const FIRST_RELIABLE_1900_SERIAL = 61;
/** Serials of 9999-12-31, the last day Excel can store, in each date system. */
const LAST_1900_SERIAL = 2_958_465;
const LAST_1904_SERIAL = 2_957_003;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const WHOLE_NUMBER = /^\d+$/;

type Normalized = { value: unknown } | { error: string };

/**
 * Checks every data row of the worksheet: headers, cell types, the
 * registration schema and repeated document numbers or emails. The first
 * valid row of a document number or an email is kept; later ones are
 * rejected, so the review and the import report the same rows.
 */
export function validateWorksheet({
  rows,
  date1904,
}: Worksheet): ImportValidation {
  const [header, ...dataRows] = rows;
  if (header?.rowNumber !== HEADER_ROW_NUMBER) {
    throw new WorkbookFormatError(
      `Row ${HEADER_ROW_NUMBER} must contain the template headers.`,
    );
  }
  if (dataRows.length === 0) {
    throw new WorkbookFormatError('The workbook has no data rows.');
  }

  const columns = readHeaders(header);
  const validRows: ValidRow[] = [];
  const rejectedRows: ImportRejectionDto[] = [];
  const firstRows: FirstRows = { byDocument: new Map(), byEmail: new Map() };

  for (const row of dataRows) {
    const result = validateRow(row, columns, date1904);
    if ('errors' in result) {
      rejectedRows.push({
        row: row.rowNumber,
        reason: INVALID_ROW,
        errors: result.errors,
      });
      continue;
    }

    const repeated = findRepeatedValue(result.data, firstRows);
    if (repeated) {
      rejectedRows.push({
        row: row.rowNumber,
        reason: DUPLICATE_IN_FILE,
        errors: [repeated],
      });
      continue;
    }
    rememberRow(result.data, row.rowNumber, firstRows);
    validRows.push({ row: row.rowNumber, data: result.data });
  }

  return { totalRows: dataRows.length, validRows, rejectedRows };
}

/** Maps each column of the header row to its template field. */
function readHeaders(header: WorksheetRow): Map<number, ImportColumn> {
  const columns = new Map<number, ImportColumn>();
  const problems: string[] = [];

  for (const [column, cell] of header.cells) {
    const name = cell.kind === 'text' ? fieldName(cell.value) : '';
    if (!isImportColumn(name)) {
      problems.push(`Column ${columnLetter(column)} has an unknown header.`);
      continue;
    }
    if ([...columns.values()].includes(name)) {
      problems.push(`The header "${name}" is repeated.`);
      continue;
    }
    columns.set(column, name);
  }

  const missing = IMPORT_COLUMNS.filter(
    (name) => name !== 'sex' && ![...columns.values()].includes(name),
  );
  if (missing.length > 0)
    problems.push(`Missing headers: ${missing.join(', ')}.`);
  if (problems.length > 0) throw new WorkbookFormatError(problems.join(' '));
  return columns;
}

function validateRow(
  row: WorksheetRow,
  columns: ReadonlyMap<number, ImportColumn>,
  date1904: boolean,
): { data: CreateBeneficiaryDto } | { errors: RowError[] } {
  const input: Record<string, unknown> = {};
  const errors: RowError[] = [];

  for (const [column, cell] of row.cells) {
    const field = columns.get(column);
    if (field === undefined) {
      errors.push({
        field: null,
        message: `Column ${columnLetter(column)} is not part of the template.`,
      });
      continue;
    }
    const normalized = normalizeCell(
      importCell(field, cell),
      COLUMN_KINDS[field],
      date1904,
    );
    if ('error' in normalized)
      errors.push({ field, message: normalized.error });
    else input[field] = normalized.value;
  }

  const parsed = createBeneficiarySchema.safeParse(input);
  if (parsed.success && errors.length === 0) return { data: parsed.data };

  const schemaErrors = parsed.success
    ? []
    : parsed.error.issues
        .map((issue) => ({
          field: issue.path.join('.') || null,
          message: issue.message,
        }))
        .filter(({ field }) => !errors.some((error) => error.field === field));
  return { errors: [...errors, ...schemaErrors] };
}

function normalizeCell(
  cell: CellValue,
  kind: ColumnKind,
  date1904: boolean,
): Normalized {
  if (cell.kind === 'formula') return { error: 'Formulas are not allowed.' };
  if (cell.kind === 'unsupported' || cell.kind === 'boolean') {
    return { error: 'The cell does not hold a valid value.' };
  }

  switch (kind) {
    case 'text':
      return cell.kind === 'text'
        ? { value: cell.value }
        : { error: 'Must be entered as text, not as a number.' };
    case 'integer':
      return toInteger(cell);
    case 'date':
      return toCalendarDate(cell, date1904);
  }
}

function toInteger(cell: CellValue): Normalized {
  if (cell.kind === 'number' && Number.isInteger(cell.value))
    return { value: cell.value };
  if (cell.kind === 'text' && WHOLE_NUMBER.test(cell.value.trim())) {
    return { value: Number(cell.value.trim()) };
  }
  return { error: 'Must be a whole number.' };
}

/** Accepts `YYYY-MM-DD` text or a whole Excel date serial; never a time. */
function toCalendarDate(cell: CellValue, date1904: boolean): Normalized {
  if (cell.kind === 'text' && ISO_DATE.test(cell.value.trim())) {
    return { value: cell.value.trim() };
  }
  if (cell.kind === 'number') return fromSerial(cell.value, date1904);
  return { error: 'Must be a date in YYYY-MM-DD format.' };
}

function fromSerial(serial: number, date1904: boolean): Normalized {
  const firstSerial = date1904 ? 0 : FIRST_RELIABLE_1900_SERIAL;
  if (
    !Number.isInteger(serial) ||
    serial < firstSerial ||
    serial > (date1904 ? LAST_1904_SERIAL : LAST_1900_SERIAL)
  ) {
    return { error: 'Must be a date without time.' };
  }
  const epoch = date1904 ? EXCEL_1904_EPOCH : EXCEL_1900_EPOCH;
  // UTC arithmetic: the serial is a calendar day, so no time zone applies.
  return {
    value: new Date(epoch + serial * MS_PER_DAY).toISOString().slice(0, 10),
  };
}

/** Worksheet row of the first valid row of each document number and email. */
interface FirstRows {
  byDocument: Map<string, number>;
  byEmail: Map<string, number>;
}

/** Emails are compared without case, like the account check of a registration. */
function emailKey(email: string): string {
  return email.toLowerCase();
}

function findRepeatedValue(
  data: CreateBeneficiaryDto,
  { byDocument, byEmail }: FirstRows,
): RowError | null {
  const documentRow = byDocument.get(data.documentNumber);
  if (documentRow !== undefined) {
    return {
      field: 'documentNumber',
      message: `The document number is repeated: row ${documentRow} already uses it.`,
    };
  }
  const emailRow = byEmail.get(emailKey(data.email));
  if (emailRow !== undefined) {
    return {
      field: 'email',
      message: `The email is repeated: row ${emailRow} already uses it.`,
    };
  }
  return null;
}

function rememberRow(
  data: CreateBeneficiaryDto,
  rowNumber: number,
  { byDocument, byEmail }: FirstRows,
): void {
  byDocument.set(data.documentNumber, rowNumber);
  byEmail.set(emailKey(data.email), rowNumber);
}

function isImportColumn(name: string): name is ImportColumn {
  return IMPORT_COLUMNS.some((column) => column === name);
}

/** 0 → A, 27 → AB. */
function columnLetter(column: number): string {
  const letter = String.fromCharCode(65 + (column % 26));
  return column < 26
    ? letter
    : columnLetter(Math.floor(column / 26) - 1) + letter;
}

function importCell(field: ImportColumn, cell: CellValue): CellValue {
  if (
    ['documentNumber', 'phone', 'iesId'].includes(field) &&
    cell.kind === 'number' &&
    Number.isSafeInteger(cell.value) &&
    cell.value >= 0 &&
    cell.value < 1e15
  )
    return { kind: 'text', value: String(cell.value) };
  if (field === 'sex' && cell.kind === 'text') {
    const values = new Map([
      ['femenino', 'FEMALE'],
      ['masculino', 'MALE'],
      ['otro', 'OTHER'],
      ['no reportado', 'NOT_REPORTED'],
    ]);
    return {
      kind: 'text',
      value: values.get(normalized(cell.value)) ?? cell.value,
    };
  }
  return cell;
}
