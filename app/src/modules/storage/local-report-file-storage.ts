import { constants } from 'node:fs';
import {
  mkdir,
  open,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ReportFileNotFoundError,
  ReportFileStorage,
  type StoredReportFile,
} from '../../common/ports/report-file-storage.js';
import {
  DEFAULT_REPORT_STORAGE_DIR,
  REPORT_STORAGE_DIR_ENV,
} from '../../config/report-exports.js';

/** Only the API user may read or write the folder (rwx------ / rw-------). */
const FOLDER_MODE = 0o700;
const FILE_MODE = 0o600;

const EXTENSION = '.xlsx';
/** A file is written under this name and renamed when complete. */
const PARTIAL = '.partial';
/** The id of an export: no separators, no dots, no hidden names. */
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9-]*$/;

/**
 * Report files on a folder of the server (a Docker volume only the API
 * mounts). The name of a file is the id of its export, checked to stay
 * inside the folder; symbolic links are not followed.
 */
@Injectable()
export class LocalReportFileStorage
  extends ReportFileStorage
  implements OnModuleInit
{
  private readonly root: string;

  constructor(config: ConfigService) {
    super();
    this.root = resolve(
      config.get<string>(REPORT_STORAGE_DIR_ENV) ?? DEFAULT_REPORT_STORAGE_DIR,
    );
  }

  async onModuleInit(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: FOLDER_MODE });
  }

  async write(exportId: string, content: Uint8Array): Promise<void> {
    const path = this.pathOf(exportId);
    const partial = this.pathOf(exportId, `${EXTENSION}${PARTIAL}`);
    await mkdir(this.root, { recursive: true, mode: FOLDER_MODE });
    try {
      // Written apart and renamed: a reader never sees half a file.
      await writeFile(partial, content, { mode: FILE_MODE });
      await rename(partial, path);
    } catch (error) {
      await rm(partial, { force: true });
      throw error;
    }
  }

  async open(exportId: string): Promise<Readable> {
    try {
      const handle = await open(
        this.pathOf(exportId),
        constants.O_RDONLY | constants.O_NOFOLLOW,
      );
      return handle.createReadStream();
    } catch (error) {
      if (isMissing(error)) throw new ReportFileNotFoundError(exportId);
      throw error;
    }
  }

  async remove(exportId: string): Promise<void> {
    await rm(this.pathOf(exportId), { force: true });
    await rm(this.pathOf(exportId, `${EXTENSION}${PARTIAL}`), { force: true });
  }

  async list(): Promise<StoredReportFile[]> {
    const found: StoredReportFile[] = [];
    for (const entry of await readdir(this.root, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const exportId = entry.name.replace(/\.xlsx(\.partial)?$/, '');
      if (exportId === entry.name || !SAFE_ID.test(exportId)) continue;
      const { mtime } = await stat(resolve(this.root, entry.name));
      found.push({ exportId, modifiedAt: mtime });
    }
    return found;
  }

  /** Resolves the path of an export file and refuses anything outside the root. */
  private pathOf(exportId: string, extension = EXTENSION): string {
    if (!SAFE_ID.test(exportId)) {
      throw new Error(`"${exportId}" is not a valid export id.`);
    }
    const path = resolve(this.root, `${exportId}${extension}`);
    const fromRoot = relative(this.root, path);
    if (!fromRoot || fromRoot.startsWith('..') || isAbsolute(fromRoot)) {
      throw new Error('Report file path leaves the report storage.');
    }
    return path;
  }
}

/** ENOENT, or ELOOP when the name is a symbolic link (O_NOFOLLOW). */
function isMissing(error: unknown): boolean {
  if (!(error instanceof Error) || !('code' in error)) return false;
  return error.code === 'ENOENT' || error.code === 'ELOOP';
}
