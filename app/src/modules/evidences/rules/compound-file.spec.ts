// cspell:words difat
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildCompoundFile,
  wordDocumentStream,
} from '../../../../test/support/compound-file-builder.js';
import { openCompoundFile } from './compound-file.js';

const FIXTURES = resolve(
  import.meta.dirname,
  '../../../../test/fixtures/evidences',
);
const names = (content: Buffer) => openCompoundFile(content)?.names ?? null;

const SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

/**
 * A crafted file whose header and DIFAT chain name sector 0 as every FAT
 * sector: without the checks, the reader would join that sector once per
 * entry, hundreds of times the size of the file.
 */
function repeatedFatSectors(difatSectors: number): Buffer {
  const file = Buffer.alloc(512 + (difatSectors + 1) * 512);
  Buffer.from(SIGNATURE).copy(file);
  file.writeUInt16LE(9, 0x1e);
  file.writeUInt32LE(109 + 127 * difatSectors, 0x2c);
  file.writeUInt32LE(1, 0x44);
  for (let sector = 1; sector <= difatSectors; sector++) {
    const next = sector < difatSectors ? sector + 1 : 0xfffffffe;
    file.writeUInt32LE(next, 512 + sector * 512 + 508);
  }
  return file;
}

describe('openCompoundFile', () => {
  it('lists the entries of a compound file', () => {
    expect(names(buildCompoundFile(['WordDocument']))).toEqual(
      new Set(['Root Entry', 'WordDocument']),
    );
  });

  it('follows the DIFAT chain of a large file', () => {
    expect(names(buildCompoundFile(['Workbook'], { fatSectors: 110 }))).toEqual(
      new Set(['Root Entry', 'Workbook']),
    );
  });

  it('refuses a FAT that repeats a sector, without amplifying memory', () => {
    const before = process.memoryUsage().arrayBuffers;

    expect(names(repeatedFatSectors(400))).toBeNull();
    // Without the checks this reads about 26 MB from a 200 KB file.
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(5e6);
  });

  it('refuses a header that claims more FAT sectors than the file has', () => {
    const file = buildCompoundFile(['Workbook']);
    file.writeUInt32LE(0xffffffff, 0x2c);

    expect(names(file)).toBeNull();
  });

  it('refuses a directory chain that loops', () => {
    const file = buildCompoundFile(['Workbook']);
    // Sector 1 (the directory) points back to itself in the FAT.
    file.writeUInt32LE(1, 512 + 4);

    expect(names(file)).toBeNull();
  });

  it('refuses something that is not a compound file', () => {
    expect(names(Buffer.from('%PDF-1.7'))).toBeNull();
    expect(names(Buffer.alloc(0))).toBeNull();
  });

  it('reads a stream from regular sectors', () => {
    const content = wordDocumentStream('x'.repeat(1500));
    const file = openCompoundFile(
      buildCompoundFile([{ name: 'WordDocument', content }]),
    );

    expect(file?.readStream('WordDocument')).toEqual(content);
    expect(file?.readStream('Missing')).toBeNull();
  });

  it('reads the streams of real files, also from the mini stream', () => {
    const doc = openCompoundFile(readFileSync(resolve(FIXTURES, 'note.doc')));
    const xls = openCompoundFile(readFileSync(resolve(FIXTURES, 'sheet.xls')));

    // The FIB of Word starts with 0xA5EC; a BIFF8 workbook, with BOF.
    expect(doc?.readStream('WordDocument')?.readUInt16LE(0)).toBe(0xa5ec);
    expect(xls?.readStream('Workbook')?.readUInt16LE(0)).toBe(0x0809);
  });
});
