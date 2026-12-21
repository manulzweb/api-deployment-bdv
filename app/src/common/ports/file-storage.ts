import type { Readable } from 'node:stream';

/**
 * A file in the private storage of the API: the folder of its IES and an
 * opaque name. Neither part ever comes from the request.
 */
export interface StoredFileRef {
  folder: string;
  name: string;
}

/** Thrown when a stored file is missing from the storage. */
export class StoredFileNotFoundError extends Error {
  constructor(readonly file: StoredFileRef) {
    super(`Stored file ${file.folder}/${file.name} does not exist.`);
    this.name = StoredFileNotFoundError.name;
  }
}

/** One folder per IES, so the files of each IES stay apart. */
export abstract class IesFolders {
  /** Creates the folder; does nothing when it already exists. */
  abstract create(folder: string): Promise<void>;
  /** Whether the folder holds at least one file. */
  abstract hasFiles(folder: string): Promise<boolean>;
}

/** Writes and reads files of the private storage. It never lists them. */
export abstract class FileStorage {
  /** Writes a new file; refuses to overwrite an existing one. */
  abstract write(file: StoredFileRef, content: Buffer): Promise<void>;
  /** Opens a file to stream it; throws {@link StoredFileNotFoundError}. */
  abstract open(file: StoredFileRef): Promise<Readable>;
  /** Deletes a file; does nothing when it does not exist. */
  abstract remove(file: StoredFileRef): Promise<void>;
}
