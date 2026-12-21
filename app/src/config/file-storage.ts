/** Environment variable with the root folder of the private file storage. */
export const FILE_STORAGE_DIR_ENV = 'FILE_STORAGE_DIR';

/**
 * Root folder when the variable is missing, relative to the working folder.
 * docker-compose.yml mounts a volume at /app/storage, which is this folder
 * inside the container.
 */
export const DEFAULT_FILE_STORAGE_DIR = 'storage';

/** Largest file an upload may carry: 10 MiB. */
export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024;

/** Requests per minute and account on each evidence route, against probing. */
export const FILE_REQUESTS_PER_MINUTE = 60;
