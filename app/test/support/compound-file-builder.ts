// cspell:words difat BOUNDSHEET FILEPASS
/**
 * Writes a minimal Compound File Binary (OLE2) with 512-byte sectors whose
 * directory holds the given entries, as legacy .doc and .xls files do. An
 * entry given by name only is an empty stream. The mini stream cutoff is 0, so
 * every stream lives in regular sectors.
 */
const SECTOR = 512;
const ENTRIES_PER_SECTOR = SECTOR / 128;
const FAT_ENTRIES_PER_SECTOR = SECTOR / 4;
const HEADER_DIFAT_SLOTS = 109;
const END_OF_CHAIN = 0xfffffffe;
const FREE_SECTOR = 0xffffffff;
const FAT_SECTOR = 0xfffffffd;
const DIFAT_SECTOR = 0xfffffffc;

export type CompoundEntry = string | { name: string; content: Buffer };

export interface CompoundFileOptions {
  /** FAT sectors to write; more than 109 needs a DIFAT sector. */
  fatSectors?: number;
}

export function buildCompoundFile(
  entries: CompoundEntry[],
  { fatSectors = 1 }: CompoundFileOptions = {},
): Buffer {
  const streams = entries.map((entry) =>
    typeof entry === 'string'
      ? { name: entry, content: Buffer.alloc(0) }
      : entry,
  );
  const all = [{ name: 'Root Entry', content: Buffer.alloc(0) }, ...streams];
  const directorySectors = Math.ceil(all.length / ENTRIES_PER_SECTOR);
  const difatSectors = fatSectors > HEADER_DIFAT_SLOTS ? 1 : 0;
  if (fatSectors - HEADER_DIFAT_SLOTS > FAT_ENTRIES_PER_SECTOR - 1) {
    throw new Error('Too many FAT sectors for one DIFAT sector.');
  }
  const firstDifat = fatSectors;
  const firstDirectory = fatSectors + difatSectors;

  // Each stream with content gets consecutive sectors after the directory.
  let next = firstDirectory + directorySectors;
  const starts = all.map(({ content }) => {
    if (content.length === 0) return END_OF_CHAIN;
    const start = next;
    next += Math.ceil(content.length / SECTOR);
    return start;
  });
  if (next > fatSectors * FAT_ENTRIES_PER_SECTOR) {
    throw new Error('Not enough FAT sectors.');
  }

  const header = Buffer.alloc(SECTOR);
  Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(header);
  header.writeUInt16LE(0x3e, 0x18); // minor version
  header.writeUInt16LE(3, 0x1a); // major version 3: 512-byte sectors
  header.writeUInt16LE(0xfffe, 0x1c); // little endian
  header.writeUInt16LE(9, 0x1e); // sector shift
  header.writeUInt16LE(6, 0x20); // mini sector shift
  header.writeUInt32LE(fatSectors, 0x2c);
  header.writeUInt32LE(firstDirectory, 0x30);
  header.writeUInt32LE(0, 0x38); // mini stream cutoff: no mini streams
  header.writeUInt32LE(END_OF_CHAIN, 0x3c); // no mini FAT
  header.writeUInt32LE(difatSectors ? firstDifat : END_OF_CHAIN, 0x44);
  header.writeUInt32LE(difatSectors, 0x48);
  for (let slot = 0; slot < HEADER_DIFAT_SLOTS; slot++) {
    header.writeUInt32LE(
      slot < fatSectors ? slot : FREE_SECTOR,
      0x4c + slot * 4,
    );
  }

  const fat = new Uint32Array(fatSectors * FAT_ENTRIES_PER_SECTOR).fill(
    FREE_SECTOR,
  );
  for (let sector = 0; sector < fatSectors; sector++) fat[sector] = FAT_SECTOR;
  if (difatSectors) fat[firstDifat] = DIFAT_SECTOR;
  const link = (start: number, count: number) => {
    for (let index = 0; index < count; index++) {
      fat[start + index] =
        index === count - 1 ? END_OF_CHAIN : start + index + 1;
    }
  };
  link(firstDirectory, directorySectors);
  all.forEach(({ content }, index) => {
    if (content.length > 0) {
      link(starts[index], Math.ceil(content.length / SECTOR));
    }
  });
  const fatBytes = Buffer.alloc(fat.length * 4);
  fat.forEach((value, index) => fatBytes.writeUInt32LE(value, index * 4));

  const difat = Buffer.alloc(difatSectors * SECTOR, 0xff);
  if (difatSectors) {
    for (let index = HEADER_DIFAT_SLOTS; index < fatSectors; index++) {
      difat.writeUInt32LE(index, (index - HEADER_DIFAT_SLOTS) * 4);
    }
    difat.writeUInt32LE(END_OF_CHAIN, SECTOR - 4);
  }

  const directory = Buffer.alloc(directorySectors * SECTOR);
  all.forEach(({ name, content }, index) => {
    const at = index * 128;
    const encoded = Buffer.from(name, 'utf16le');
    encoded.copy(directory, at);
    directory.writeUInt16LE(encoded.length + 2, at + 0x40);
    directory[at + 0x42] = index === 0 ? 5 : 2; // root or stream
    directory.writeUInt32LE(FREE_SECTOR, at + 0x44); // left sibling
    directory.writeUInt32LE(FREE_SECTOR, at + 0x48); // right sibling
    directory.writeUInt32LE(FREE_SECTOR, at + 0x4c); // child
    directory.writeUInt32LE(starts[index], at + 0x74);
    directory.writeUInt32LE(content.length, at + 0x78);
  });

  const data = all
    .filter(({ content }) => content.length > 0)
    .map(({ content }) => {
      const padded = Buffer.alloc(Math.ceil(content.length / SECTOR) * SECTOR);
      content.copy(padded);
      return padded;
    });
  return Buffer.concat([header, fatBytes, difat, directory, ...data]);
}

/** A WordDocument stream: the FIB header, then `text` as 8-bit text. */
export function wordDocumentStream(
  text = 'Evidence',
  encrypted = false,
): Buffer {
  const fib = Buffer.alloc(0x20);
  fib.writeUInt16LE(0xa5ec, 0);
  fib.writeUInt16LE(encrypted ? 0x0100 : 0, 0x0a);
  return Buffer.concat([fib, Buffer.from(text, 'latin1')]);
}

/** A workbook stream with one BOUNDSHEET record per sheet type given. */
export function workbookStream(
  sheetTypes: number[] = [0],
  encrypted = false,
): Buffer {
  const record = (type: number, data: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt16LE(type, 0);
    head.writeUInt16LE(data.length, 2);
    return Buffer.concat([head, data]);
  };
  const bof = record(0x0809, Buffer.alloc(16));
  const filepass = encrypted ? [record(0x002f, Buffer.alloc(6))] : [];
  const sheets = sheetTypes.map((type) => {
    const data = Buffer.alloc(8);
    data[5] = type;
    return record(0x0085, data);
  });
  return Buffer.concat([
    bof,
    ...filepass,
    ...sheets,
    record(0x000a, Buffer.alloc(0)),
  ]);
}

/** A minimal valid legacy Word document. */
export const legacyWordFile = (text?: string): Buffer =>
  buildCompoundFile([
    { name: 'WordDocument', content: wordDocumentStream(text) },
  ]);

/** A minimal valid legacy Excel workbook. */
export const legacyExcelFile = (sheetTypes?: number[]): Buffer =>
  buildCompoundFile([
    { name: 'Workbook', content: workbookStream(sheetTypes) },
  ]);
