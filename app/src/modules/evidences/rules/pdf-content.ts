// cspell:words Unzlib ObjStm Decode Parms XFA
import { Unzlib } from 'fflate';
import {
  CONTENT_OK,
  NOT_MATCHING,
  refused,
  startsWith,
  type ContentCheck,
} from './content-check.js';

const PDF_SIGNATURE = Buffer.from('%PDF-', 'latin1');

/**
 * PDF names of active content: scripts, actions that open programs, files or
 * remote documents, embedded files and media, and forms that send data. A
 * scanned certificate or a report never needs them.
 */
const ACTIVE_NAMES = new Set([
  'JavaScript',
  'JS',
  'Launch',
  'EmbeddedFile',
  'EmbeddedFiles',
  'RichMedia',
  'XFA',
  'SubmitForm',
  'ImportData',
  'GoToE',
  'GoToR',
]);
/**
 * Names short enough to appear by chance in binary data (images, fonts):
 * they are only looked for outside the streams and inside object streams.
 */
const SHORT_NAMES = new Set(['JS', 'XFA']);
/**
 * Encryption leaves the dictionaries readable (only strings and streams are
 * encrypted), so an encrypted PDF is checked like any other, but its object
 * streams cannot be read: an encrypted PDF that has them is refused.
 */
const ENCRYPT_NAME = 'Encrypt';

/** A PDF name, with the #xx escapes that can hide it. */
const NAME = /\/((?:[^\s/[\]<>(){}%#]|#[0-9A-Fa-f]{2})+)/g;
const STREAM_START = /stream\r?\n/g;
const END_STREAM = 'endstream';
/** Text before a stream keyword where its dictionary is looked for. */
const DICTIONARY_WINDOW = 2048;
/** Inflated bytes of all object streams together; more is refused. */
const MAX_INFLATED_BYTES = 32 * 1024 * 1024;
/** Compressed bytes fed to the inflater at a time (at most ~1 MB out each). */
const INFLATE_CHUNK = 1024;

/**
 * Accepts a PDF (it starts with "%PDF-") without active content. Refuses a PDF with active content, or one whose object streams cannot be
 * inspected (encrypted, another filter, damaged or too large). Names are decoded first, so "/Java#53cript"
 * is "/JavaScript"; compressed object streams (PDF 1.5) are inflated, with a
 * limit, and checked as well.
 */
export function checkPdf(content: Buffer): ContentCheck {
  if (!startsWith(content, PDF_SIGNATURE)) return NOT_MATCHING;
  const text = content.toString('latin1');
  const { outside, streams } = splitStreams(text);

  const found = activeName(outside, true) ?? activeName(text, false);
  if (found) return activeContent(found);
  const encrypted = namesIn(outside).has(ENCRYPT_NAME);

  let inflated = 0;
  for (const stream of streams) {
    if (!namesIn(stream.dictionary).has('ObjStm')) continue;
    if (encrypted) {
      return refused(
        'Encrypted PDF files with object streams cannot be inspected; save the file without protection.',
      );
    }
    const decoded = inflateObjectStream(stream, MAX_INFLATED_BYTES - inflated);
    if (decoded === null) {
      return refused('The PDF has object streams that cannot be inspected.');
    }
    inflated += decoded.length;
    const hidden = activeName(decoded.toString('latin1'), true);
    if (hidden) return activeContent(hidden);
  }
  return CONTENT_OK;
}

interface PdfStream {
  dictionary: string;
  body: Buffer;
}

/**
 * Separates the stream bodies from the rest. A body ends at the first
 * "endstream"; a stream without one runs to the end of the file.
 */
function splitStreams(text: string): { outside: string; streams: PdfStream[] } {
  const outside: string[] = [];
  const streams: PdfStream[] = [];
  let cursor = 0;
  STREAM_START.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = STREAM_START.exec(text))) {
    // "endstream" also ends with "stream": it is not a start.
    if (text.slice(Math.max(0, match.index - 3), match.index) === 'end') {
      continue;
    }
    const bodyStart = match.index + match[0].length;
    const end = text.indexOf(END_STREAM, bodyStart);
    const bodyEnd = end < 0 ? text.length : end;
    const before = text.slice(cursor, match.index);
    outside.push(before);
    streams.push({
      dictionary: text.slice(
        Math.max(cursor, match.index - DICTIONARY_WINDOW),
        match.index,
      ),
      body: Buffer.from(text.slice(bodyStart, bodyEnd), 'latin1'),
    });
    cursor = end < 0 ? text.length : end + END_STREAM.length;
    STREAM_START.lastIndex = cursor;
  }
  outside.push(text.slice(cursor));
  return { outside: outside.join('\n'), streams };
}

/** The first active name; short names only when `all`. */
function activeName(text: string, all: boolean): string | null {
  for (const name of namesIn(text)) {
    if (!ACTIVE_NAMES.has(name)) continue;
    if (all || !SHORT_NAMES.has(name)) return name;
  }
  return null;
}

function namesIn(text: string): Set<string> {
  const names = new Set<string>();
  NAME.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = NAME.exec(text))) {
    names.add(
      match[1].replace(/#([0-9A-Fa-f]{2})/g, (_, hex: string) =>
        String.fromCharCode(Number.parseInt(hex, 16)),
      ),
    );
  }
  return names;
}

/**
 * The content of an object stream compressed with FlateDecode alone, or null
 * when it has another filter, decode parameters, is damaged or would inflate
 * past `budget` bytes.
 */
function inflateObjectStream(stream: PdfStream, budget: number): Buffer | null {
  const names = namesIn(stream.dictionary);
  const filters = [...names].filter((name) => name.endsWith('Decode'));
  if (names.has('DecodeParms')) return null;
  if (filters.length === 0) return stream.body;
  if (filters.length !== 1 || filters[0] !== 'FlateDecode') return null;

  const parts: Uint8Array[] = [];
  let size = 0;
  let overflow = false;
  const inflater = new Unzlib((data) => {
    size += data.length;
    if (size > budget) overflow = true;
    else parts.push(data);
  });
  try {
    for (
      let at = 0;
      at < stream.body.length && !overflow;
      at += INFLATE_CHUNK
    ) {
      const end = Math.min(at + INFLATE_CHUNK, stream.body.length);
      inflater.push(stream.body.subarray(at, end), end === stream.body.length);
    }
  } catch {
    return null;
  }
  return overflow ? null : Buffer.concat(parts);
}

function activeContent(name: string): ContentCheck {
  return refused(`PDF files with active content (/${name}) are not accepted.`);
}
