import type { CreateBeneficiaryDto } from '../dto/create-beneficiary.dto.js';

/**
 * Bulk import template (HU-06, provisional until the frontend agreement):
 * the first row of the first worksheet holds these headers, in any order.
 */
export const IMPORT_COLUMNS = [
  'fullName',
  'documentNumber',
  'email',
  'phone',
  'originSchool',
  'iesId',
  'programId',
  'currentSemester',
  'admissionDate',
  'cohortYear',
] as const satisfies ReadonlyArray<keyof CreateBeneficiaryDto>;

export type ImportColumn = (typeof IMPORT_COLUMNS)[number];

/**
 * How a cell of each column is read. Text columns only accept text cells, so
 * a document number typed as a number (which loses its leading zeros) is
 * rejected instead of being converted.
 */
export type ColumnKind = 'text' | 'integer' | 'date';

export const COLUMN_KINDS: Readonly<Record<ImportColumn, ColumnKind>> = {
  fullName: 'text',
  documentNumber: 'text',
  email: 'text',
  phone: 'text',
  originSchool: 'text',
  iesId: 'text',
  programId: 'text',
  currentSemester: 'integer',
  admissionDate: 'date',
  cohortYear: 'integer',
};

/** Row of the worksheet that holds the headers. */
export const HEADER_ROW_NUMBER = 1;

/**
 * Limits of an uploaded workbook. File size, rows and the first worksheet
 * follow the proposed contract (pending team and frontend approval); the rest
 * bound the work done on a hostile file.
 */
export const IMPORT_LIMITS = {
  /** Size of the uploaded (compressed) file. */
  maxFileBytes: 2 * 1024 * 1024,
  /** Rows with data, without the header row. */
  maxDataRows: 1000,
  /** Entries listed in the ZIP container. */
  maxZipEntries: 256,
  /** Bytes actually inflated from the parts that are read. */
  maxUncompressedBytes: 8 * 1024 * 1024,
  /** Columns a cell may use (A to AX); the template needs 10. */
  maxColumns: 50,
  /** `<c>` elements of the worksheet, empty ones included. */
  maxCells: 100_000,
  /** Entries of the shared string table. */
  maxSharedStrings: 100_000,
  /** Characters of one text cell (Excel's own limit). */
  maxCellTextLength: 32_767,
} as const;

export type ImportLimits = {
  readonly [K in keyof typeof IMPORT_LIMITS]: number;
};
