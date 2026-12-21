// cspell:words fflate instr ddeauto ddelink activex aFChunk embeddings BIFF FILEPASS BOUNDSHEET
import { unzipSync, strFromU8 } from 'fflate';
import { openCompoundFile } from './compound-file.js';
import {
  CONTENT_OK as OK,
  NOT_MATCHING,
  refused as unsafe,
  startsWith,
  type ContentCheck,
} from './content-check.js';

const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
/** An Office document has a few dozen parts; far more means a crafted archive. */
const OFFICE_MAX_ENTRIES = 1000;
/** Largest part that is inflated to be inspected, and all of them together. */
const MAX_INSPECTED_PART_BYTES = 16 * 1024 * 1024;
const MAX_INSPECTED_BYTES = 32 * 1024 * 1024;

export type OfficeKind = 'word' | 'excel';

interface OpenXmlKind {
  required: string[];
  /** Parts whose text is inspected besides the relationships. */
  inspected: RegExp;
  check: (text: string) => string | null;
}

const OPEN_XML: Record<OfficeKind, OpenXmlKind> = {
  word: {
    required: ['[Content_Types].xml', 'word/document.xml'],
    inspected: /^word\/[^/]+\.xml$/,
    check: (text) => (hasDdeField(text) ? 'DDE fields' : null),
  },
  excel: {
    required: ['[Content_Types].xml', 'xl/workbook.xml'],
    inspected: /^xl\/worksheets\/[^/]+\.xml$/,
    check: (text) => (hasDdeFormula(text) ? 'DDE formulas' : null),
  },
};

/**
 * Parts that carry code or other files: VBA projects, embedded objects and
 * packages, ActiveX controls, and links to other workbooks.
 */
const ACTIVE_PARTS: [RegExp, string][] = [
  [/(^|\/)vbaProject\.bin$/i, 'macros'],
  [/(^|\/)vbaData\.xml$/i, 'macros'],
  [/(^|\/)embeddings\//i, 'embedded objects'],
  [/(^|\/)oleObject[^/]*\.bin$/i, 'embedded objects'],
  [/(^|\/)activeX\//i, 'ActiveX controls'],
  [/^xl\/externalLinks\//i, 'links to other workbooks'],
  [/^xl\/macrosheets\//i, 'Excel 4.0 macros'],
];

/** A relationship element and its attributes. */
const RELATIONSHIP = /<Relationship\b([^>]*)\/?>/g;
const attribute = (attrs: string, name: string): string | null =>
  new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(attrs)?.[1] ?? null;

/**
 * Checks a DOCX or XLSX: a ZIP with the parts of its kind, without macros,
 * embedded objects, ActiveX, external links, remote templates or other
 * external relationships (only hyperlinks may point outside), and without
 * DDE. The relationships, the content types and the text parts are inflated
 * with a size limit; a part over the limit is not accepted.
 */
export function checkOpenXml(content: Buffer, kind: OfficeKind): ContentCheck {
  if (!startsWith(content, ZIP_SIGNATURE)) return NOT_MATCHING;
  const spec = OPEN_XML[kind];

  const names = new Set<string>();
  try {
    unzipSync(content, {
      filter: (entry) => {
        names.add(entry.name);
        // Throwing stops the reading at once; the catch rejects the file.
        if (names.size > OFFICE_MAX_ENTRIES) {
          throw new Error('Too many entries.');
        }
        return false;
      },
    });
  } catch {
    return NOT_MATCHING;
  }
  if (!spec.required.every((part) => names.has(part))) return NOT_MATCHING;
  for (const [pattern, what] of ACTIVE_PARTS) {
    if ([...names].some((name) => pattern.test(name))) {
      return activeContent(what);
    }
  }

  const wanted = (name: string) =>
    name === '[Content_Types].xml' ||
    name.endsWith('.rels') ||
    spec.inspected.test(name);
  let total = 0;
  let tooLarge = false;
  let parts: Record<string, Uint8Array>;
  try {
    parts = unzipSync(content, {
      filter: (entry) => {
        if (!wanted(entry.name)) return false;
        total += entry.originalSize;
        if (
          entry.originalSize > MAX_INSPECTED_PART_BYTES ||
          total > MAX_INSPECTED_BYTES
        ) {
          tooLarge = true;
          throw new Error('Too large to inspect.');
        }
        return true;
      },
    });
  } catch {
    return tooLarge
      ? unsafe('The document is too large to be inspected.')
      : NOT_MATCHING;
  }

  for (const [name, data] of Object.entries(parts)) {
    const text = strFromU8(data, true);
    if (name === '[Content_Types].xml') {
      // A .docm or .xlsm renamed: the package declares itself macro-enabled.
      if (/macroEnabled/i.test(text)) return activeContent('macros');
    } else if (name.endsWith('.rels')) {
      const problem = checkRelationships(text);
      if (problem) return activeContent(problem);
    } else {
      const problem = spec.check(text);
      if (problem) return activeContent(problem);
    }
  }
  return OK;
}

/** Only hyperlinks may point outside the package; no attached chunks. */
function checkRelationships(text: string): string | null {
  RELATIONSHIP.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = RELATIONSHIP.exec(text))) {
    const type = attribute(match[1], 'Type') ?? '';
    if (/\/aFChunk$/i.test(type)) return 'attached documents';
    const external = /^external$/i.test(
      attribute(match[1], 'TargetMode') ?? '',
    );
    if (external && !/\/hyperlink$/i.test(type)) {
      return 'external references';
    }
  }
  return null;
}

/**
 * A DDE or DDEAUTO field, also when its code is split over several runs or
 * written with character references.
 */
function hasDdeField(xml: string): boolean {
  const codes: string[] = [];
  for (const run of xml.matchAll(
    /<w:instrText\b[^>]*>([^<]*)<\/w:instrText>/g,
  )) {
    codes.push(run[1]);
  }
  for (const simple of xml.matchAll(/\bw:instr\s*=\s*"([^"]*)"/g)) {
    codes.push(' ', simple[1], ' ');
  }
  return /(^|[^A-Z])DDE(AUTO)?\b/i.test(decodeXml(codes.join('')).trim());
}

/** A formula with a DDE reference: application|topic!item. */
function hasDdeFormula(xml: string): boolean {
  for (const formula of xml.matchAll(/<f\b[^>]*>([^<]*)<\/f>/g)) {
    if (/[A-Za-z0-9_.]+\s*\|/.test(decodeXml(formula[1]))) return true;
  }
  return false;
}

function decodeXml(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Storages and streams that hold VBA macros in a legacy Office file. */
const LEGACY_MACRO_ENTRIES = [
  'Macros',
  '_VBA_PROJECT_CUR',
  'VBA',
  '_VBA_PROJECT',
];
/** Storages and streams of embedded objects and packages. */
const LEGACY_OBJECT_ENTRIES = ['ObjectPool', '\u0001Ole10Native'];
/** Embedded objects of a legacy workbook are storages named MBD<hex>. */
const LEGACY_EXCEL_OBJECT = /^MBD[0-9A-F]{8}$/i;
const LEGACY_ENCRYPTED_ENTRY = 'EncryptedPackage';

/**
 * Checks a DOC or XLS: a compound file with the main stream of its kind,
 * without VBA macros, embedded objects or encryption. The workbook is read to
 * refuse Excel 4.0 macro sheets; the Word document, to refuse DDE fields.
 */
export function checkLegacyOffice(
  content: Buffer,
  kind: OfficeKind,
): ContentCheck {
  const file = openCompoundFile(content);
  if (!file) return NOT_MATCHING;
  const { names } = file;

  const main =
    kind === 'word'
      ? ['WordDocument'].find((name) => names.has(name))
      : ['Workbook', 'Book'].find((name) => names.has(name));
  if (!main) return NOT_MATCHING;
  if (names.has(LEGACY_ENCRYPTED_ENTRY)) return encrypted();
  if (LEGACY_MACRO_ENTRIES.some((entry) => names.has(entry))) {
    return activeContent('macros');
  }
  if (
    LEGACY_OBJECT_ENTRIES.some((entry) => names.has(entry)) ||
    [...names].some((name) => LEGACY_EXCEL_OBJECT.test(name))
  ) {
    return activeContent('embedded objects');
  }

  const stream = file.readStream(main);
  if (!stream) return NOT_MATCHING;
  return kind === 'word'
    ? checkWordStream(stream)
    : checkWorkbookStream(stream);
}

/** BIFF record types read in a workbook stream. */
const BIFF_FILEPASS = 0x002f;
const BIFF_BOUNDSHEET = 0x0085;
/** Sheet types of BOUNDSHEET that hold code: macro sheet and VBA module. */
const CODE_SHEET_TYPES = new Set([0x01, 0x06]);

/**
 * Walks the BIFF records of a workbook: an encrypted workbook (FILEPASS)
 * cannot be inspected, and a macro sheet is Excel 4.0 code.
 */
function checkWorkbookStream(stream: Buffer): ContentCheck {
  let at = 0;
  while (at + 4 <= stream.length) {
    const type = stream.readUInt16LE(at);
    const length = stream.readUInt16LE(at + 2);
    const data = stream.subarray(at + 4, at + 4 + length);
    if (type === BIFF_FILEPASS) return encrypted();
    if (type === BIFF_BOUNDSHEET && data.length >= 6) {
      if (CODE_SHEET_TYPES.has(data[5])) {
        return activeContent('Excel 4.0 macros');
      }
    }
    at += 4 + length;
  }
  return OK;
}

/** First bytes of the Word FIB, the header of the WordDocument stream. */
const WORD_FIB_IDENT = 0xa5ec;
/** Bit of the flags of the FIB (offset 0x0A) that marks encryption. */
const WORD_ENCRYPTED_FLAG = 0x0100;
/**
 * The start of a DDE field: the character 0x13, then the code, in 8-bit text
 * or in UTF-16 (where a null byte follows each letter).
 */
const DDE_FIELD = /\u0013[\s\u0000]*D\u0000?D\u0000?E/i;

/** Refuses an encrypted Word document and one with a DDE field. */
function checkWordStream(stream: Buffer): ContentCheck {
  if (stream.length < 0x0c || stream.readUInt16LE(0) !== WORD_FIB_IDENT) {
    return NOT_MATCHING;
  }
  if (stream.readUInt16LE(0x0a) & WORD_ENCRYPTED_FLAG) return encrypted();
  if (DDE_FIELD.test(stream.toString('latin1'))) {
    return activeContent('DDE fields');
  }
  return OK;
}

function activeContent(what: string): ContentCheck {
  return unsafe(`Office files with ${what} are not accepted.`);
}

function encrypted(): ContentCheck {
  return unsafe(
    'Encrypted Office files cannot be inspected; save the file without a password.',
  );
}
