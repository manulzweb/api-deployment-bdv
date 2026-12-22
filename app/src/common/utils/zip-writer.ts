// cspell:words fflate
import { crc32 } from 'node:zlib';
import { Deflate } from 'fflate';

/** One file being written: its text arrives in pieces. */
export interface ZipEntryStream {
  push(data: Uint8Array): void;
  end(): void;
}

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const VERSION = 20;
const DEFLATE = 8;
/** 1980-01-01 00:00 in MS-DOS format: the same bytes for the same content. */
const DOS_TIME = 0;
const DOS_DATE = 0x21;
/** Without ZIP64 a size or offset fits in 32 bits. */
const MAX_ZIP32 = 0xffff_ffff;
const MAX_ENTRIES = 0xffff;

interface CentralEntry {
  name: Uint8Array;
  crc: number;
  compressedSize: number;
  size: number;
  offset: number;
}

/**
 * Writes a ZIP package (an XLSX is one) whose files are compressed as their
 * text arrives, so only compressed bytes stay in memory. Each file is
 * written with its CRC and sizes in the local header, the same as in the
 * central directory: readers that check both, such as LibreOffice, open it.
 * Files are written one at a time, in the order they end.
 */
export class ZipWriter {
  private readonly parts: Uint8Array[] = [];
  private readonly entries: CentralEntry[] = [];
  private offset = 0;

  /** A file whose content is pushed in pieces and closed with `end`. */
  open(name: string): ZipEntryStream {
    const chunks: Uint8Array[] = [];
    const state = { crc: 0, size: 0, ended: false };
    const deflate = new Deflate({ level: 6 }, (chunk) => chunks.push(chunk));
    return {
      push: (data) => {
        if (state.ended) throw new Error('Zip entry already closed.');
        state.crc = crc32(data, state.crc);
        state.size += data.length;
        deflate.push(data);
      },
      end: () => {
        if (state.ended) return;
        state.ended = true;
        deflate.push(new Uint8Array(0), true);
        this.write(name, state.crc, state.size, chunks);
      },
    };
  }

  /** A file whose content is known. */
  add(name: string, data: Uint8Array): void {
    const entry = this.open(name);
    entry.push(data);
    entry.end();
  }

  /** The whole package, with its central directory. */
  finish(): Uint8Array {
    const directoryOffset = this.offset;
    for (const entry of this.entries) this.emit(centralHeader(entry));
    const directorySize = this.offset - directoryOffset;
    this.emit(
      endOfDirectory(this.entries.length, directorySize, directoryOffset),
    );
    const bytes = new Uint8Array(this.offset);
    this.parts.reduce((at, part) => {
      bytes.set(part, at);
      return at + part.length;
    }, 0);
    return bytes;
  }

  private write(
    fileName: string,
    crc: number,
    size: number,
    chunks: Uint8Array[],
  ): void {
    const compressedSize = chunks.reduce((total, c) => total + c.length, 0);
    if (
      size > MAX_ZIP32 ||
      this.offset + compressedSize > MAX_ZIP32 ||
      this.entries.length === MAX_ENTRIES
    ) {
      throw new Error('Zip package too large.');
    }
    const entry: CentralEntry = {
      name: new TextEncoder().encode(fileName),
      crc,
      compressedSize,
      size,
      offset: this.offset,
    };
    this.entries.push(entry);
    this.emit(localHeader(entry));
    for (const chunk of chunks) this.emit(chunk);
  }

  private emit(part: Uint8Array): void {
    this.parts.push(part);
    this.offset += part.length;
  }
}

function localHeader(entry: CentralEntry): Uint8Array {
  const header = new DataView(new ArrayBuffer(30 + entry.name.length));
  header.setUint32(0, LOCAL_HEADER, true);
  header.setUint16(4, VERSION, true);
  header.setUint16(6, 0, true);
  header.setUint16(8, DEFLATE, true);
  header.setUint16(10, DOS_TIME, true);
  header.setUint16(12, DOS_DATE, true);
  header.setUint32(14, entry.crc, true);
  header.setUint32(18, entry.compressedSize, true);
  header.setUint32(22, entry.size, true);
  header.setUint16(26, entry.name.length, true);
  header.setUint16(28, 0, true);
  const bytes = new Uint8Array(header.buffer);
  bytes.set(entry.name, 30);
  return bytes;
}

function centralHeader(entry: CentralEntry): Uint8Array {
  const header = new DataView(new ArrayBuffer(46 + entry.name.length));
  header.setUint32(0, CENTRAL_HEADER, true);
  header.setUint16(4, VERSION, true);
  header.setUint16(6, VERSION, true);
  header.setUint16(8, 0, true);
  header.setUint16(10, DEFLATE, true);
  header.setUint16(12, DOS_TIME, true);
  header.setUint16(14, DOS_DATE, true);
  header.setUint32(16, entry.crc, true);
  header.setUint32(20, entry.compressedSize, true);
  header.setUint32(24, entry.size, true);
  header.setUint16(28, entry.name.length, true);
  // Extra field, comment, disk, internal and external attributes: none.
  header.setUint32(42, entry.offset, true);
  const bytes = new Uint8Array(header.buffer);
  bytes.set(entry.name, 46);
  return bytes;
}

function endOfDirectory(
  entries: number,
  size: number,
  offset: number,
): Uint8Array {
  const record = new DataView(new ArrayBuffer(22));
  record.setUint32(0, END_OF_CENTRAL_DIRECTORY, true);
  record.setUint16(8, entries, true);
  record.setUint16(10, entries, true);
  record.setUint32(12, size, true);
  record.setUint32(16, offset, true);
  return new Uint8Array(record.buffer);
}
