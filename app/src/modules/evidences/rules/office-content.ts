// cspell:words fflate instr ddeauto ddelink activex aFChunk embeddings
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

/** Parts a Word package must have. */
const REQUIRED_PARTS = ['[Content_Types].xml', 'word/document.xml'];
/** Parts whose text is inspected besides the relationships. */
const INSPECTED_PARTS = /^word\/[^/]+\.xml$/;

/**
 * Parts that carry code or other files: VBA projects, embedded objects and
 * packages and ActiveX controls.
 */
const ACTIVE_PARTS: [RegExp, string][] = [
  [/(^|\/)vbaProject\.bin$/i, 'macros'],
  [/(^|\/)vbaData\.xml$/i, 'macros'],
  [/(^|\/)embeddings\//i, 'embedded objects'],
  [/(^|\/)oleObject[^/]*\.bin$/i, 'embedded objects'],
  [/(^|\/)activeX\//i, 'ActiveX controls'],
];

/** A relationship element and its attributes. */
const RELATIONSHIP = /<Relationship\b([^>]*)\/?>/g;
const attribute = (attrs: string, name: string): string | null =>
  new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(attrs)?.[1] ?? null;

/**
 * Checks a DOCX: a ZIP with the parts of a Word document, without macros,
 * embedded objects, ActiveX, external links, remote templates or other
 * external relationships (only hyperlinks may point outside), and without
 * DDE. The relationships, the content types and the text parts are inflated
 * with a size limit; a part over the limit is not accepted.
 */
export function checkOpenXml(content: Buffer): ContentCheck {
  if (!startsWith(content, ZIP_SIGNATURE)) return NOT_MATCHING;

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
  if (!REQUIRED_PARTS.every((part) => names.has(part))) return NOT_MATCHING;
  for (const [pattern, what] of ACTIVE_PARTS) {
    if ([...names].some((name) => pattern.test(name))) {
      return activeContent(what);
    }
  }

  const wanted = (name: string) =>
    name === '[Content_Types].xml' ||
    name.endsWith('.rels') ||
    INSPECTED_PARTS.test(name);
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
      // A .docm renamed: the package declares itself macro-enabled.
      if (/macroEnabled/i.test(text)) return activeContent('macros');
    } else if (name.endsWith('.rels')) {
      const problem = checkRelationships(text);
      if (problem) return activeContent(problem);
    } else if (hasDdeField(text)) {
      return activeContent('DDE fields');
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
const LEGACY_ENCRYPTED_ENTRY = 'EncryptedPackage';

/**
 * Checks a DOC: a compound file with the Word stream, without VBA macros,
 * embedded objects, encryption or DDE fields.
 */
export function checkLegacyOffice(content: Buffer): ContentCheck {
  const file = openCompoundFile(content);
  if (!file) return NOT_MATCHING;
  const { names } = file;

  if (!names.has('WordDocument')) return NOT_MATCHING;
  if (names.has(LEGACY_ENCRYPTED_ENTRY)) return encrypted();
  if (LEGACY_MACRO_ENTRIES.some((entry) => names.has(entry))) {
    return activeContent('macros');
  }
  if (LEGACY_OBJECT_ENTRIES.some((entry) => names.has(entry))) {
    return activeContent('embedded objects');
  }

  const stream = file.readStream('WordDocument');
  return stream ? checkWordStream(stream) : NOT_MATCHING;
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
