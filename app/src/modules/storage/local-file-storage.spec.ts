import {
  mkdtemp,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StoredFileNotFoundError } from '../../common/ports/file-storage.js';
import { FILE_STORAGE_DIR_ENV } from '../../config/file-storage.js';
import { LocalFileStorage } from './local-file-storage.js';

/**
 * Windows keeps no permission bits: Node always reports 0666 for something
 * writable. Everywhere else, the real mode of the file is checked.
 */
const reportedMode = (mode: number) =>
  process.platform === 'win32' ? 0o666 : mode;

describe('LocalFileStorage', () => {
  let root: string;
  let storage: LocalFileStorage;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'bdv-storage-'));
    storage = new LocalFileStorage(
      new ConfigService({ [FILE_STORAGE_DIR_ENV]: root }),
    );
    await storage.onModuleInit();
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('creates a private folder per IES, once', async () => {
    await storage.create('SIM-900001');
    await storage.create('SIM-900001');

    const folder = await stat(join(root, 'SIM-900001'));
    expect(folder.isDirectory()).toBe(true);
    expect(folder.mode & 0o777).toBe(reportedMode(0o700));
    await expect(storage.hasFiles('SIM-900001')).resolves.toBe(false);
  });

  it('writes a private file and streams it back', async () => {
    const file = { folder: 'SIM-900001', name: 'a.pdf' };
    await storage.write(file, Buffer.from('%PDF-1.7'));

    expect((await stat(join(root, 'SIM-900001', 'a.pdf'))).mode & 0o777).toBe(
      reportedMode(0o600),
    );
    await expect(text(await storage.open(file))).resolves.toBe('%PDF-1.7');
    await expect(storage.hasFiles('SIM-900001')).resolves.toBe(true);
  });

  it('keeps the files of a student in its own folder', async () => {
    const file = { folder: 'SIM-900001', subfolder: '1094001', name: 'a.pdf' };
    await storage.write(file, Buffer.from('content'));

    await expect(
      readFile(join(root, 'SIM-900001', '1094001', 'a.pdf'), 'utf8'),
    ).resolves.toBe('content');
    await expect(text(await storage.open(file))).resolves.toBe('content');
    await expect(storage.hasFiles('SIM-900001')).resolves.toBe(true);
    await storage.remove(file);
    await expect(storage.hasFiles('SIM-900001')).resolves.toBe(false);
    await expect(
      storage.write({ ...file, subfolder: '..' }, Buffer.from('x')),
    ).rejects.toThrow('not a valid storage name');
  });

  it('never overwrites an existing file', async () => {
    const file = { folder: 'SIM-900001', name: 'a.pdf' };
    await storage.write(file, Buffer.from('first'));

    await expect(storage.write(file, Buffer.from('second'))).rejects.toThrow();
    await expect(
      readFile(join(root, 'SIM-900001', 'a.pdf'), 'utf8'),
    ).resolves.toBe('first');
  });

  it('reports a missing file and a missing folder', async () => {
    await expect(
      storage.open({ folder: 'SIM-900001', name: 'missing.pdf' }),
    ).rejects.toThrow(StoredFileNotFoundError);
    await expect(storage.hasFiles('NOT-CREATED')).resolves.toBe(false);
  });

  it('does not follow a symbolic link', async () => {
    const outside = join(root, '..', `outside-${Date.now()}.txt`);
    await writeFile(outside, 'secret');
    await storage.create('SIM-900001');
    await symlink(outside, join(root, 'SIM-900001', 'link.pdf'));

    try {
      await expect(
        storage.open({ folder: 'SIM-900001', name: 'link.pdf' }),
      ).rejects.toThrow(StoredFileNotFoundError);
    } finally {
      await rm(outside, { force: true });
    }
  });

  it.each([
    { folder: '..', name: 'passwd' },
    { folder: 'SIM-900001', name: '../../etc/passwd' },
    { folder: 'SIM-900001/..', name: 'a.pdf' },
    { folder: '/etc', name: 'passwd' },
    { folder: 'SIM-900001', name: '.env' },
  ])('refuses a path that leaves the storage: %o', async (file) => {
    await expect(storage.open(file)).rejects.toThrow(
      /not a valid storage name/,
    );
    await expect(storage.write(file, Buffer.from('x'))).rejects.toThrow(
      /not a valid storage name/,
    );
  });

  it('removes a file and ignores one that is already gone', async () => {
    const file = { folder: 'SIM-900001', name: 'a.pdf' };
    await storage.write(file, Buffer.from('x'));

    await storage.remove(file);
    await storage.remove(file);
    await expect(storage.hasFiles('SIM-900001')).resolves.toBe(false);
  });
});
