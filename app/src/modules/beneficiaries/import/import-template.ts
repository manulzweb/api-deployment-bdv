import type { CreateBeneficiaryDto } from '../dto/create-beneficiary.dto.js';

/**
 * Bulk import template (HU-06): the first row of the first worksheet holds
 * these headers, in any order.
 */
export const IMPORT_COLUMNS = [
  'fullName',
  'documentNumber',
  'email',
  'phone',
  'sex',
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
  sex: 'text',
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
 * Limits of an uploaded workbook. They bound both the accepted file and the
 * work done on a hostile file.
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
  /** Columns a cell may use (A to AX); the template needs 11. */
  maxColumns: 50,
  /** `<c>` elements of the worksheet, empty ones included. */
  maxCells: 100_000,
  /** Entries of the shared string table. */
  maxSharedStrings: 100_000,
  /** Characters of one text cell (Excel's own limit). */
  maxCellTextLength: 32_767,
} as const;

/**
 * Uploads that one instance reviews or imports at the same time, the two
 * routes together. Measured on a 4-core development machine, not an official
 * threshold: reading a workbook at the limits blocks the event loop for about
 * 0.3 s and holds about 55 MiB, so two at once keep the other routes
 * responsive. An import of 1000 rows, one transaction each, took about 25 s
 * against PostgreSQL on that machine, which `retryAfterSeconds` covers.
 */
export const IMPORT_UPLOADS = {
  capacity: 2,
  retryAfterSeconds: 30,
} as const;

export type ImportLimits = {
  readonly [K in keyof typeof IMPORT_LIMITS]: number;
};
