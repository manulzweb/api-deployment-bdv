// cspell:words apos
import { WorkbookFormatError } from './workbook-format.error.js';

/** Callbacks of {@link scanXml}. Element names arrive without prefix. */
export interface XmlHandlers {
  open?(name: string, attributes: Readonly<Record<string, string>>): void;
  text?(text: string): void;
  close?(name: string): void;
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
};

const MALFORMED_XML = 'The workbook contains malformed XML.';
/**
 * SpreadsheetML elements carry a handful of attributes (a row about ten);
 * a tag with hundreds of thousands would cost seconds of CPU and tens of MiB.
 */
const MAX_ATTRIBUTES_PER_ELEMENT = 64;
/**
 * SpreadsheetML nests a few levels (worksheet, sheetData, row, c, is, r, t;
 * extension lists add some more). Without a bound, 8 MiB of "<a>" would keep
 * millions of open names in memory.
 */
const MAX_ELEMENT_DEPTH = 64;
/**
 * Characters outside the XML 1.0 `Char` production (NUL and the other C0
 * controls, lone surrogates, U+FFFE and U+FFFF). PostgreSQL cannot store NUL
 * in text, so letting one through would fail the import with a server error.
 */
const NON_XML_CHARACTER =
  /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;
const XML_NAME = /^[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?$/;
const ATTRIBUTE = /\s+([^\s=]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
const TRAILING_SPACE = /\s*$/y;
const REFERENCE = /&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]+);/y;

interface ScanState {
  /** Qualified names of the elements still open, innermost last. */
  open: string[];
  sawRoot: boolean;
  rootClosed: boolean;
}

/**
 * Event scanner for the SpreadsheetML parts of a workbook. It accepts only
 * well-formed XML: one root element, balanced tags, valid names, unique and
 * quoted attributes and the five predefined entities. Document type
 * declarations are rejected, so no entity can expand or point outside the
 * file (XXE, "billion laughs"). It runs in one linear pass.
 *
 * A dedicated scanner is kept instead of a general XML library because only
 * this small subset is needed and anything outside it is refused.
 */
export function scanXml(xml: string, handlers: XmlHandlers): void {
  if (NON_XML_CHARACTER.test(xml)) throw new WorkbookFormatError(MALFORMED_XML);
  const state: ScanState = { open: [], sawRoot: false, rootClosed: false };
  let position = 0;

  while (position < xml.length) {
    const tagStart = xml.indexOf('<', position);
    const textEnd = tagStart === -1 ? xml.length : tagStart;
    emitText(xml.slice(position, textEnd), state, handlers);
    if (tagStart === -1) break;
    position = readMarkup(xml, tagStart, state, handlers);
  }

  if (!state.sawRoot || state.open.length > 0) {
    throw new WorkbookFormatError(MALFORMED_XML);
  }
}

function readMarkup(
  xml: string,
  start: number,
  state: ScanState,
  handlers: XmlHandlers,
): number {
  if (xml.startsWith('<?', start)) return skipPast(xml, start, '?>');
  if (xml.startsWith('<!--', start)) return skipPast(xml, start, '-->');
  if (xml.startsWith('<![CDATA[', start)) {
    if (state.open.length === 0) throw new WorkbookFormatError(MALFORMED_XML);
    const end = endOf(xml, start, ']]>');
    handlers.text?.(xml.slice(start + '<![CDATA['.length, end));
    return end + ']]>'.length;
  }
  if (xml.startsWith('<!', start)) {
    throw new WorkbookFormatError(
      'The workbook contains a document type declaration, which is not allowed.',
    );
  }
  if (xml.startsWith('</', start)) {
    return readClosingTag(xml, start, state, handlers);
  }
  return readElement(xml, start, state, handlers);
}

function readClosingTag(
  xml: string,
  start: number,
  state: ScanState,
  handlers: XmlHandlers,
): number {
  const end = endOf(xml, start, '>');
  const qualified = xml.slice(start + 2, end).trimEnd();
  if (state.open.pop() !== qualified) {
    throw new WorkbookFormatError(MALFORMED_XML);
  }
  if (state.open.length === 0) state.rootClosed = true;

  handlers.close?.(localName(qualified));
  return end + 1;
}

function readElement(
  xml: string,
  start: number,
  state: ScanState,
  handlers: XmlHandlers,
): number {
  const end = findTagEnd(xml, start);
  const selfClosing = xml[end - 1] === '/';
  const body = xml.slice(start + 1, selfClosing ? end - 1 : end);
  const nameEnd = body.search(/\s|$/);
  const qualified = body.slice(0, nameEnd);
  if (!XML_NAME.test(qualified) || state.rootClosed) {
    throw new WorkbookFormatError(MALFORMED_XML);
  }
  state.sawRoot = true;

  const name = localName(qualified);
  handlers.open?.(name, readAttributes(body.slice(nameEnd)));
  if (!selfClosing) {
    if (state.open.length >= MAX_ELEMENT_DEPTH) {
      throw new WorkbookFormatError(MALFORMED_XML);
    }
    state.open.push(qualified);
    return end + 1;
  }
  if (state.open.length === 0) state.rootClosed = true;
  handlers.close?.(name);
  return end + 1;
}

/** Index of the `>` that closes the tag, ignoring the ones inside quotes. */
function findTagEnd(xml: string, start: number): number {
  let quote: string | null = null;
  for (let index = start + 1; index < xml.length; index++) {
    const char = xml.charAt(index);
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    if (char === '<') break;
    if (char === '>') return index;
  }
  throw new WorkbookFormatError(MALFORMED_XML);
}

/**
 * Every character must belong to a `name="value"` pair and names must be
 * unique. A sticky expression walks the source once, without copying it.
 */
function readAttributes(source: string): Record<string, string> {
  const attributes = new Map<string, string>();
  let position = 0;

  for (;;) {
    TRAILING_SPACE.lastIndex = position;
    if (TRAILING_SPACE.exec(source)?.[0].length === source.length - position) {
      return Object.fromEntries(attributes);
    }
    ATTRIBUTE.lastIndex = position;
    const match = ATTRIBUTE.exec(source);
    const name = match?.[1];
    if (
      !match ||
      name === undefined ||
      !XML_NAME.test(name) ||
      attributes.has(name)
    ) {
      throw new WorkbookFormatError(MALFORMED_XML);
    }
    attributes.set(name, decodeEntities(match[2] ?? match[3] ?? ''));
    if (attributes.size > MAX_ATTRIBUTES_PER_ELEMENT) {
      throw new WorkbookFormatError(MALFORMED_XML);
    }
    position = ATTRIBUTE.lastIndex;
  }
}

function emitText(raw: string, state: ScanState, handlers: XmlHandlers): void {
  if (raw.length === 0) return;
  // Outside the root element only whitespace may appear.
  if (state.open.length === 0) {
    if (raw.trim().length > 0) throw new WorkbookFormatError(MALFORMED_XML);
    return;
  }
  if (raw.includes(']]>')) throw new WorkbookFormatError(MALFORMED_XML);
  handlers.text?.(decodeEntities(raw));
}

/** Decodes predefined and numeric references; any other `&` is an error. */
function decodeEntities(text: string): string {
  let decoded = '';
  let position = 0;
  let amp = text.indexOf('&');

  while (amp !== -1) {
    REFERENCE.lastIndex = amp;
    const match = REFERENCE.exec(text);
    const reference = match?.[1];
    if (!match || reference === undefined) {
      throw new WorkbookFormatError(MALFORMED_XML);
    }
    decoded += text.slice(position, amp) + resolveReference(reference);
    position = amp + match[0].length;
    amp = text.indexOf('&', position);
  }
  return decoded + text.slice(position);
}

function resolveReference(reference: string): string {
  if (reference.startsWith('#x')) {
    return fromCodePoint(Number.parseInt(reference.slice(2), 16));
  }
  if (reference.startsWith('#')) {
    return fromCodePoint(Number.parseInt(reference.slice(1), 10));
  }
  const named = NAMED_ENTITIES[reference];
  if (named === undefined) throw new WorkbookFormatError(MALFORMED_XML);
  return named;
}

function fromCodePoint(codePoint: number): string {
  try {
    const character = String.fromCodePoint(codePoint);
    // `&#0;` is as forbidden as a literal NUL.
    if (NON_XML_CHARACTER.test(character)) throw new RangeError();
    return character;
  } catch {
    // A code point outside Unicode or XML is a broken file, not a server error.
    throw new WorkbookFormatError(MALFORMED_XML);
  }
}

/** `x:row` and `row` are the same element; namespaces are not needed here. */
function localName(qualified: string): string {
  return qualified.slice(qualified.indexOf(':') + 1);
}

function endOf(xml: string, start: number, terminator: string): number {
  const end = xml.indexOf(terminator, start);
  if (end === -1) throw new WorkbookFormatError(MALFORMED_XML);
  return end;
}

function skipPast(xml: string, start: number, terminator: string): number {
  return endOf(xml, start, terminator) + terminator.length;
}
