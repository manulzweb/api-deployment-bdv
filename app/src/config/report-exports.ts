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
/** How long a report waits for an unavailable IES before it fails. */
export const REPORT_MAX_WAIT_MS = 60 * 60_000;

/** Wait before the first retry; it doubles on every later one. */
export const REPORT_RETRY_BASE_DELAY_MS = 60_000;

/**
 * Screen of the frontend that shows one export and downloads its file; the
 * emails link to it. Provisional until the frontend confirms the route.
 */
export const REPORT_FRONTEND_PATH = '/reports/exports';

/**
 * Most rows one export may hold. The workbook is built compressed in memory
 * before it is written to disk, so a bigger report must be narrowed with
 * filters (F-045).
 */
export const REPORT_MAX_ROWS = 100_000;

/** Environment variable with the folder that holds the report files. */
export const REPORT_STORAGE_DIR_ENV = 'REPORT_STORAGE_DIR';

/**
 * Folder when the variable is missing, relative to the working folder.
 * deploy/compose/docker-compose.dev.yml mounts a volume at /app/report-files, which is this
 * folder inside the container.
 */
export const DEFAULT_REPORT_STORAGE_DIR = 'report-files';

/**
 * A file this young may still be written by a running export, so the sweep
 * of orphan files leaves it alone.
 */
export const REPORT_ORPHAN_GRACE_MINUTES = REPORT_LEASE_MINUTES + 5;

/** Time between two sweeps of the orphan files. */
export const REPORT_ORPHAN_SWEEP_INTERVAL_MS = 60 * 60 * 1_000;
