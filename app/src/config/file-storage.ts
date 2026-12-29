/** Environment variable with the root folder of the private file storage. */
export const FILE_STORAGE_DIR_ENV = 'FILE_STORAGE_DIR';

/**
 * Root folder when the variable is missing, relative to the working folder.
 * deploy/compose/docker-compose.dev.yml mounts a volume at /app/storage, which is this folder
 * inside the container.
 */
export const DEFAULT_FILE_STORAGE_DIR = 'storage';

/** Largest file an upload may carry: 10 MiB. */
export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024;

/** Requests per minute and account on each evidence route, against probing. */
export const FILE_REQUESTS_PER_MINUTE = 60;

/**
 * Evidence uploads handled at the same time by one API instance: each one
 * holds its file (up to 10 MiB) in memory while it is checked and scanned.
 * One more is answered with 429 before its body is read.
 */
export const EVIDENCE_UPLOADS = {
  capacity: 8,
  retryAfterSeconds: 10,
} as const;
