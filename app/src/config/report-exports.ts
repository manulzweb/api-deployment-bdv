/** How often the worker looks for a pending report export. */
export const REPORT_POLL_INTERVAL_MS = 5_000;

/** Rows read from the database per batch while a report is written. */
export const REPORT_READ_BATCH_SIZE = 500;

/**
 * Minutes a worker holds a running export. After that another worker may
 * take it again, so an export left behind by a crash is not lost.
 */
export const REPORT_LEASE_MINUTES = 15;

/** Hours a ready file can be downloaded. Then it is deleted. */
export const REPORT_FILE_TTL_HOURS = 24;

/** Longest time one export may keep its read transaction open. */
export const REPORT_TRANSACTION_TIMEOUT_MS = 10 * 60 * 1_000;

/** Data rows per sheet: the Excel limit minus the three header rows. */
export const REPORT_SHEET_MAX_ROWS = 1_048_573;
