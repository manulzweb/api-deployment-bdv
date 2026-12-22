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

/**
 * Times a worker may take one export. A transient failure (database,
 * timeout, a crash) puts it back in the queue until then.
 */
export const REPORT_MAX_ATTEMPTS = 3;

/** Wait before the first retry; it doubles on every later one. */
export const REPORT_RETRY_BASE_DELAY_MS = 60_000;

/**
 * Screen of the frontend that shows one export and downloads its file; the
 * emails link to it. Provisional until the frontend confirms the route.
 */
export const REPORT_FRONTEND_PATH = '/reports/exports';

/**
 * Most rows one export may hold. The workbook is kept compressed in memory
 * and stored in PostgreSQL, so a bigger report must be narrowed with
 * filters (F-045).
 */
export const REPORT_MAX_ROWS = 100_000;
