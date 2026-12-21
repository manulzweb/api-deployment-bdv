// cspell:words openxmlformats officedocument wordprocessingml spreadsheetml msword
import { EvidenceFileFormat } from '../../../common/enums/index.js';
import {
  CONTENT_OK,
  NOT_MATCHING,
  startsWith,
  type ContentCheck,
} from './content-check.js';
import { checkLegacyOffice, checkOpenXml } from './office-content.js';
import { checkPdf } from './pdf-content.js';

/** A file type the API accepts: its extension, MIME type and content check. */
interface AllowedType {
  format: EvidenceFileFormat;
  /** Extension used for the stored file. */
  storedExtension: string;
  mimeType: string;
  /** Checks that the content is of this type and has no active content. */
  inspect: (content: Buffer) => ContentCheck;
}

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

/** Images are only checked by their signature; they are never run. */
const signature =
  (expected: Buffer) =>
  (content: Buffer): ContentCheck =>
    startsWith(content, expected) ? CONTENT_OK : NOT_MATCHING;

const PDF: AllowedType = {
  format: EvidenceFileFormat.PDF,
  storedExtension: 'pdf',
  mimeType: 'application/pdf',
  inspect: checkPdf,
};

const DOCX: AllowedType = {
  format: EvidenceFileFormat.WORD,
  storedExtension: 'docx',
  mimeType:
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  inspect: (content) => checkOpenXml(content, 'word'),
};

const DOC: AllowedType = {
  format: EvidenceFileFormat.WORD,
  storedExtension: 'doc',
  mimeType: 'application/msword',
  inspect: (content) => checkLegacyOffice(content, 'word'),
};

const XLSX: AllowedType = {
  format: EvidenceFileFormat.EXCEL,
  storedExtension: 'xlsx',
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  inspect: (content) => checkOpenXml(content, 'excel'),
};

const XLS: AllowedType = {
  format: EvidenceFileFormat.EXCEL,
  storedExtension: 'xls',
  mimeType: 'application/vnd.ms-excel',
  inspect: (content) => checkLegacyOffice(content, 'excel'),
};

const PNG: AllowedType = {
  format: EvidenceFileFormat.PNG,
  storedExtension: 'png',
  mimeType: 'image/png',
  inspect: signature(PNG_SIGNATURE),
};

const JPEG: AllowedType = {
  format: EvidenceFileFormat.JPG,
  storedExtension: 'jpg',
  mimeType: 'image/jpeg',
  inspect: signature(JPEG_SIGNATURE),
};

/** The only extensions accepted, in lower case. */
const ALLOWED_TYPES: Readonly<Record<string, AllowedType>> = {
  pdf: PDF,
  doc: DOC,
  docx: DOCX,
  xls: XLS,
  xlsx: XLSX,
  png: PNG,
  jpg: JPEG,
  jpeg: JPEG,
};

/** Extensions listed in messages and in the API documentation. */
export const ALLOWED_EVIDENCE_EXTENSIONS = Object.keys(ALLOWED_TYPES);

/** Every MIME type a download may have. */
export const EVIDENCE_DOWNLOAD_MIME_TYPES = [
  ...new Set(Object.values(ALLOWED_TYPES).map((type) => type.mimeType)),
];

/** Type of a stored file when its name has no known extension. */
const DEFAULT_TYPE_BY_FORMAT: Readonly<
  Record<EvidenceFileFormat, AllowedType>
> = {
  [EvidenceFileFormat.PDF]: PDF,
  [EvidenceFileFormat.WORD]: DOCX,
  [EvidenceFileFormat.EXCEL]: XLSX,
  [EvidenceFileFormat.PNG]: PNG,
  [EvidenceFileFormat.JPG]: JPEG,
};

/**
 * Extension and MIME type to serve a stored file with. The upload names the
 * file with the extension of its type (a .doc and a .docx share the WORD
 * format), so the stored name decides.
 */
export function storedFileType(
  storedName: string,
  format: EvidenceFileFormat,
): { extension: string; mimeType: string } {
  const extension = extensionOf(storedName);
  const type = Object.hasOwn(ALLOWED_TYPES, extension)
    ? ALLOWED_TYPES[extension]
    : DEFAULT_TYPE_BY_FORMAT[format];
  return { extension: type.storedExtension, mimeType: type.mimeType };
}

/** What the client sent: the name, the declared MIME type and the bytes. */
export interface UploadedEvidenceFile {
  originalName: string;
  mimeType: string;
  content: Buffer;
}

export type EvidenceFileCheck =
  | { valid: true; format: EvidenceFileFormat; storedExtension: string }
  | { valid: false; problem: string };

/**
 * Accepts a file only when its extension is allowed, the declared MIME type is
 * the one of that extension and the content is really of that type. The three
 * must agree, so renaming a file or lying about its type is not enough. PDF
 * and Office files with active content (scripts, macros, embedded objects,
 * external references, DDE) or that cannot be inspected are refused.
 */
export function checkEvidenceFile(
  file: UploadedEvidenceFile,
): EvidenceFileCheck {
  if (file.content.length === 0) {
    return { valid: false, problem: 'The file is empty.' };
  }

  const type = ALLOWED_TYPES[extensionOf(file.originalName)];
  if (!Object.hasOwn(ALLOWED_TYPES, extensionOf(file.originalName)) || !type) {
    return {
      valid: false,
      problem: `Only these file extensions are allowed: ${ALLOWED_EVIDENCE_EXTENSIONS.join(', ')}.`,
    };
  }
  if (normalizeMimeType(file.mimeType) !== type.mimeType) {
    return {
      valid: false,
      problem: `A .${extensionOf(file.originalName)} file must be sent as ${type.mimeType}.`,
    };
  }
  const inspected = type.inspect(file.content);
  if (!inspected.ok) return { valid: false, problem: inspected.problem };

  return {
    valid: true,
    format: type.format,
    storedExtension: type.storedExtension,
  };
}

/** Lower-case text after the last dot, or "" when there is none. */
function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return '';
  return fileName.slice(dot + 1).toLowerCase();
}

/** "Image/PNG; charset=x" is "image/png". */
function normalizeMimeType(mimeType: string): string {
  return mimeType.split(';')[0].trim().toLowerCase();
}
