import { constants } from 'node:fs';
import { mkdir, open, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  FileStorage,
  IesFolders,
  StoredFileNotFoundError,
  type StoredFileRef,
} from '../../common/ports/file-storage.js';
import {
  DEFAULT_FILE_STORAGE_DIR,
  FILE_STORAGE_DIR_ENV,
} from '../../config/file-storage.js';

/** Only the API user may read or write the storage (rwx------ / rw-------). */
const FOLDER_MODE = 0o700;
const FILE_MODE = 0o600;

/** One path segment: no separators, no "." or "..", no hidden names. */
const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * Files on a folder of the server (a Docker volume only the API mounts). Every
 * path is checked to stay inside the root, symbolic links are not followed,
 * and there is no way to list a folder: a file is reached only by its name.
 */
@Injectable()
export class LocalFileStorage
  extends FileStorage
  implements IesFolders, OnModuleInit
{
  private readonly root: string;

  constructor(config: ConfigService) {
    super();
    this.root = resolve(
      config.get<string>(FILE_STORAGE_DIR_ENV) ?? DEFAULT_FILE_STORAGE_DIR,
    );
  }

  async onModuleInit(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: FOLDER_MODE });
  }

  async create(folder: string): Promise<void> {
    await mkdir(this.folderPath(folder), {
      recursive: true,
      mode: FOLDER_MODE,
    });
  }

  async hasFiles(folder: string): Promise<boolean> {
    try {
      // A student folder that was left empty does not count.
      const entries = await readdir(this.folderPath(folder), {
        recursive: true,
        withFileTypes: true,
      });
      return entries.some((entry) => entry.isFile());
    } catch (error) {
      if (isMissing(error)) return false;
      throw error;
    }
  }

  async write(file: StoredFileRef, content: Buffer): Promise<void> {
    const path = this.filePath(file);
    await mkdir(dirname(path), { recursive: true, mode: FOLDER_MODE });
    // "wx" fails when the name exists: a write never replaces another file.
    await writeFile(path, content, {
      flag: 'wx',
      mode: FILE_MODE,
    });
  }

  async open(file: StoredFileRef): Promise<Readable> {
    try {
      const handle = await open(
        this.filePath(file),
        constants.O_RDONLY | constants.O_NOFOLLOW,
      );
      return handle.createReadStream();
    } catch (error) {
      if (isMissing(error)) throw new StoredFileNotFoundError(file);
      throw error;
    }
  }

  async remove(file: StoredFileRef): Promise<void> {
    await rm(this.filePath(file), { force: true });
  }

  private folderPath(folder: string): string {
    return this.inside(assertSegment(folder));
  }

  private filePath({ folder, subfolder, name }: StoredFileRef): string {
    const parts = subfolder ? [folder, subfolder, name] : [folder, name];
    return this.inside(...parts.map(assertSegment));
  }

  /** Resolves the path and refuses anything outside the root. */
  private inside(...segments: string[]): string {
    const path = resolve(this.root, ...segments);
    const fromRoot = relative(this.root, path);
    if (!fromRoot || fromRoot.startsWith('..') || isAbsolute(fromRoot)) {
      throw new Error(`Path "${segments.join('/')}" leaves the file storage.`);
    }
    return path;
  }
}

function assertSegment(segment: string): string {
  if (!SAFE_SEGMENT.test(segment) || segment.includes('..')) {
    throw new Error(`"${segment}" is not a valid storage name.`);
  }
  return segment;
}

/** ENOENT, or ELOOP when the name is a symbolic link (O_NOFOLLOW). */
function isMissing(error: unknown): boolean {
  if (!(error instanceof Error) || !('code' in error)) return false;
  return error.code === 'ENOENT' || error.code === 'ELOOP';
}
