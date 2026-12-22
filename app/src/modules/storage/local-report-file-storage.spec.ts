import {
  mkdir,
  mkdtemp,
  readdir,
  rm,
  stat,
  utimes,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ReportFileNotFoundError } from '../../common/ports/report-file-storage.js';
import { REPORT_STORAGE_DIR_ENV } from '../../config/report-exports.js';
import { LocalReportFileStorage } from './local-report-file-storage.js';

const ID = '0b6f4c6e-4d49-4b8c-9d77-5f8a1c2b3d4e';

describe('LocalReportFileStorage', () => {
  let parent: string;
  let root: string;
  let storage: LocalReportFileStorage;

  beforeEach(async () => {
    parent = await mkdtemp(join(tmpdir(), 'bdv-reports-'));
    root = join(parent, 'reports');
    storage = new LocalReportFileStorage(
      new ConfigService({ [REPORT_STORAGE_DIR_ENV]: root }),
    );
    await storage.onModuleInit();
  });

  afterEach(async () => {
    await rm(parent, { recursive: true, force: true });
  });

  it('creates the folder, private, and names the file after the export id', async () => {
    await storage.write(ID, Buffer.from('xlsx'));

    expect((await stat(root)).isDirectory()).toBe(true);
    expect(await readdir(root)).toEqual([`${ID}.xlsx`]);
    if (process.platform !== 'win32') {
      expect((await stat(root)).mode & 0o777).toBe(0o700);
      expect((await stat(join(root, `${ID}.xlsx`))).mode & 0o777).toBe(0o600);
    }
    await expect(text(await storage.open(ID))).resolves.toBe('xlsx');
  });

  it('replaces the file left by an earlier attempt and leaves no partial file', async () => {
    await storage.write(ID, Buffer.from('first'));
    await storage.write(ID, Buffer.from('second'));

    await expect(text(await storage.open(ID))).resolves.toBe('second');
    expect(await readdir(root)).toEqual([`${ID}.xlsx`]);
  });

  it('reports a missing file and deletes idempotently', async () => {
    await expect(storage.open(ID)).rejects.toThrow(ReportFileNotFoundError);

    await storage.write(ID, Buffer.from('x'));
    await storage.remove(ID);
    await storage.remove(ID);

    expect(await readdir(root)).toEqual([]);
  });

  it.each([
    '../secret',
    '..',
    'a/b',
    'a\\b',
    '/etc/passwd',
    '.env',
    '',
    'a..b/c',
  ])('refuses the id %j: no path traversal', async (id) => {
    await expect(storage.write(id, Buffer.from('x'))).rejects.toThrow(
      /not a valid export id/,
    );
    await expect(storage.open(id)).rejects.toThrow(/not a valid export id/);
    await expect(storage.remove(id)).rejects.toThrow(/not a valid export id/);
  });

  it('lists the files with their export id and date, ignoring anything else', async () => {
    await storage.write(ID, Buffer.from('x'));
    await writeFile(join(root, 'notes.txt'), 'x');
    await writeFile(join(root, `${ID}x.xlsx.partial`), 'x');
    await mkdir(join(root, 'folder.xlsx'));
    const old = new Date('2026-01-01T00:00:00Z');
    await utimes(join(root, `${ID}x.xlsx.partial`), old, old);

    const found = await storage.list();

    expect(found.map((file) => file.exportId).sort()).toEqual(
      [ID, `${ID}x`].sort(),
    );
    expect(
      found.find((file) => file.exportId === `${ID}x`)?.modifiedAt,
    ).toEqual(old);
  });
});
