// cspell:words difat
/**
 * Minimal reader of the Compound File Binary format (OLE2), the container of
 * the legacy Word (.doc) and Excel (.xls) documents. It lists the directory
 * entries and reads a stream by name. Every chain of sectors is checked
 * against loops and the size of the file, so a crafted file never makes the
 * reader use more memory than the file itself.
 */

const COMPOUND_FILE_SIGNATURE = Buffer.from([
  0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
]);

const HEADER_SIZE = 512;
const DIRECTORY_ENTRY_SIZE = 128;
/** Header slots for the first FAT sectors (the DIFAT in the header). */
const HEADER_DIFAT_SLOTS = 109;
/** Sector numbers at or above this one are markers, not sectors. */
const MAX_REGULAR_SECTOR = 0xfffffffa;
const END_OF_CHAIN = 0xfffffffe;
const FREE_SECTOR = 0xffffffff;
const UNUSED_ENTRY = 0;
const STREAM_ENTRY = 2;
const ROOT_ENTRY = 5;
const MINI_SECTOR_SIZE = 64;

interface DirectoryEntry {
  name: string;
  type: number;
  startSector: number;
  size: number;
}

interface MiniStream {
  stream: Buffer;
  fat: Uint32Array;
}

/** A compound file opened for inspection. */
export interface CompoundFile {
  /** Names of every storage and stream. */
  readonly names: ReadonlySet<string>;
  /** The content of a stream, or null when it is missing or damaged. */
  readStream(name: string): Buffer | null;
}

/** Opens a compound file, or answers null when it is not a well-formed one. */
export function openCompoundFile(content: Buffer): CompoundFile | null {
  try {
    return open(content);
  } catch {
    // Out-of-range reads of a damaged file: not a valid document.
    return null;
  }
}

function open(content: Buffer): CompoundFile | null {
  if (content.length < HEADER_SIZE) return null;
  if (!content.subarray(0, 8).equals(COMPOUND_FILE_SIGNATURE)) return null;

  const sectorShift = content.readUInt16LE(0x1e);
  if (sectorShift !== 9 && sectorShift !== 12) return null;
  const sectorSize = 1 << sectorShift;
  const sectorCount = Math.floor((content.length - HEADER_SIZE) / sectorSize);
  if (sectorCount <= 0) return null;

  const sectorAt = (sector: number): Buffer | null => {
    if (sector >= sectorCount) return null;
    const start = HEADER_SIZE + sector * sectorSize;
    return content.subarray(start, start + sectorSize);
  };

  const fatSectors = readFatSectorList(
    content,
    sectorSize,
    sectorCount,
    sectorAt,
  );
  if (!fatSectors) return null;
  const fat = readFat(fatSectors, sectorAt);
  if (!fat) return null;
  const chain = (start: number) => readChain(start, fat, sectorAt);

  const directory = chain(content.readUInt32LE(0x30));
  if (!directory) return null;
  const entries: DirectoryEntry[] = [];
  for (
    let at = 0;
    at + DIRECTORY_ENTRY_SIZE <= directory.length;
    at += DIRECTORY_ENTRY_SIZE
  ) {
    const entry = readEntry(directory.subarray(at, at + DIRECTORY_ENTRY_SIZE));
    if (entry) entries.push(entry);
  }

  const miniCutoff = content.readUInt32LE(0x38);
  const root = entries.find((entry) => entry.type === ROOT_ENTRY);
  let mini: MiniStream | null | undefined;
  const miniStream = (): MiniStream | null => {
    if (mini !== undefined) return mini;
    const stream = root ? chain(root.startSector) : null;
    const table = chain(content.readUInt32LE(0x3c));
    mini = stream && table ? { stream, fat: toUint32Array(table) } : null;
    return mini;
  };

  return {
    names: new Set(entries.map((entry) => entry.name)),
    readStream(name) {
      const entry = entries.find(
        (candidate) =>
          candidate.type === STREAM_ENTRY && candidate.name === name,
      );
      if (!entry) return null;
      const data =
        entry.size < miniCutoff
          ? readMiniChain(entry.startSector, miniStream())
          : chain(entry.startSector);
      if (!data || data.length < entry.size) return null;
      return data.subarray(0, entry.size);
    },
  };
}

/**
 * Sector numbers of the FAT: the header slots, then the DIFAT chain. Each one
 * must be a distinct sector of the file, so the FAT read later is never larger
 * than the file itself: a crafted header cannot make the server read the same
 * sector again and again.
 */
function readFatSectorList(
  content: Buffer,
  sectorSize: number,
  sectorCount: number,
  sectorAt: (sector: number) => Buffer | null,
): number[] | null {
  const fatSectorCount = content.readUInt32LE(0x2c);
  if (fatSectorCount === 0 || fatSectorCount > sectorCount) return null;
  const list: number[] = [];
  const seen = new Set<number>();
  const add = (sector: number): boolean => {
    if (sector >= sectorCount || seen.has(sector)) return false;
    seen.add(sector);
    list.push(sector);
    return true;
  };
  for (
    let slot = 0;
    slot < HEADER_DIFAT_SLOTS && list.length < fatSectorCount;
    slot++
  ) {
    if (!add(content.readUInt32LE(0x4c + slot * 4))) return null;
  }

  const perDifatSector = sectorSize / 4 - 1;
  const visited = new Set<number>();
  let difat = content.readUInt32LE(0x44);
  while (list.length < fatSectorCount) {
    if (difat > MAX_REGULAR_SECTOR || visited.has(difat)) return null;
    visited.add(difat);
    const data = sectorAt(difat);
    if (!data) return null;
    for (
      let slot = 0;
      slot < perDifatSector && list.length < fatSectorCount;
      slot++
    ) {
      if (!add(data.readUInt32LE(slot * 4))) return null;
    }
    difat = data.readUInt32LE(perDifatSector * 4);
  }
  return list;
}

/** The FAT as one array: the next sector of each sector. */
function readFat(
  fatSectors: number[],
  sectorAt: (sector: number) => Buffer | null,
): Uint32Array | null {
  const parts: Buffer[] = [];
  for (const sector of fatSectors) {
    const data = sectorAt(sector);
    if (!data) return null;
    parts.push(data);
  }
  return toUint32Array(Buffer.concat(parts));
}

/**
 * The sectors of a chain, joined. Each sector is read once at most, so the
 * result is never larger than the file.
 */
function readChain(
  start: number,
  fat: Uint32Array,
  sectorAt: (sector: number) => Buffer | null,
): Buffer | null {
  const parts: Buffer[] = [];
  const visited = new Set<number>();
  let sector = start;
  while (sector !== END_OF_CHAIN) {
    // A loop or a jump outside the file is a crafted or damaged file.
    if (sector > MAX_REGULAR_SECTOR || visited.has(sector)) return null;
    visited.add(sector);
    const data = sectorAt(sector);
    if (!data) return null;
    parts.push(data);
    sector = fat[sector] ?? FREE_SECTOR;
    if (sector === FREE_SECTOR) return null;
  }
  return Buffer.concat(parts);
}

/** A chain of 64-byte sectors of the mini stream, for small streams. */
function readMiniChain(start: number, mini: MiniStream | null): Buffer | null {
  if (!mini) return null;
  const parts: Buffer[] = [];
  const visited = new Set<number>();
  let sector = start;
  while (sector !== END_OF_CHAIN) {
    if (sector > MAX_REGULAR_SECTOR || visited.has(sector)) return null;
    visited.add(sector);
    const at = sector * MINI_SECTOR_SIZE;
    if (at + MINI_SECTOR_SIZE > mini.stream.length) return null;
    parts.push(mini.stream.subarray(at, at + MINI_SECTOR_SIZE));
    sector = mini.fat[sector] ?? FREE_SECTOR;
    if (sector === FREE_SECTOR) return null;
  }
  return Buffer.concat(parts);
}

/** A directory entry, or null for an unused one. */
function readEntry(entry: Buffer): DirectoryEntry | null {
  const type = entry[0x42];
  if (type === UNUSED_ENTRY) return null;
  const length = entry.readUInt16LE(0x40);
  // The length counts the final null character, two bytes.
  if (length < 2 || length > 64 || length % 2 !== 0) return null;
  return {
    name: entry.subarray(0, length - 2).toString('utf16le'),
    type,
    startSector: entry.readUInt32LE(0x74),
    // Only the low 32 bits: no stream of a 10 MiB file is larger.
    size: entry.readUInt32LE(0x78),
  };
}

function toUint32Array(data: Buffer): Uint32Array {
  const values = new Uint32Array(Math.floor(data.length / 4));
  for (let index = 0; index < values.length; index++) {
    values[index] = data.readUInt32LE(index * 4);
  }
  return values;
}
