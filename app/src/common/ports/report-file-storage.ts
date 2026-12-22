import type { Readable } from 'node:stream';

/** Thrown when the file of an export is not in the storage. */
export class ReportFileNotFoundError extends Error {
  constructor(readonly exportId: string) {
    super(`File of report export ${exportId} does not exist.`);
    this.name = ReportFileNotFoundError.name;
  }
}

/** A file found in the storage, named by the export it belongs to. */
export interface StoredReportFile {
  exportId: string;
  modifiedAt: Date;
}

/**
 * Private folder with the workbooks of the report exports. A file is named
 * only by the id of its export, lives until it is delivered or expires, and
 * is never served statically.
 */
export abstract class ReportFileStorage {
  /** Writes the file of an export; replaces one left by an earlier attempt. */
  abstract write(exportId: string, content: Uint8Array): Promise<void>;
  /** Opens the file to stream it; throws {@link ReportFileNotFoundError}. */
  abstract open(exportId: string): Promise<Readable>;
  /** Deletes the file; does nothing when it does not exist. */
  abstract remove(exportId: string): Promise<void>;
  /** Every file in the storage, to find the ones no export claims. */
  abstract list(): Promise<StoredReportFile[]>;
}
