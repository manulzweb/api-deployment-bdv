// cspell:words fflate openxmlformats officedocument wordprocessingml spreadsheetml
import { unzipSync } from 'fflate';
import { EvidenceFileFormat } from '../../../common/enums/index.js';

/** A file type the API accepts: its extension, MIME type and content check. */
interface AllowedType {
  format: EvidenceFileFormat;
  /** Extension used for the stored file. */
  storedExtension: string;
  mimeType: string;
  matchesContent: (content: Buffer) => boolean;
}

const PDF_SIGNATURE = Buffer.from('%PDF-', 'latin1');
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);
const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

/** Parts every Word document has. */
const DOCX_REQUIRED_PARTS = ['[Content_Types].xml', 'word/document.xml'];
/** A part with VBA macros, wherever it is placed in the archive. */
const DOCX_MACRO_PART = /(^|\/)vbaProject\.bin$/i;
/** A Word document has a few dozen parts; far more means a crafted archive. */
const DOCX_MAX_ENTRIES = 1000;

const PDF: AllowedType = {
  format: EvidenceFileFormat.PDF,
  storedExtension: 'pdf',
  mimeType: 'application/pdf',
  matchesContent: (content) => startsWith(content, PDF_SIGNATURE),
};

const DOCX: AllowedType = {
  format: EvidenceFileFormat.WORD,
  storedExtension: 'docx',
  mimeType:
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  matchesContent: (content) => isOfficeDocument(content, DOCX_REQUIRED_PARTS),
};

/** No longer accepted; kept to serve files stored before. */
const XLSX: AllowedType = {
  format: EvidenceFileFormat.EXCEL,
  storedExtension: 'xlsx',
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  matchesContent: (content) =>
    isOfficeDocument(content, ['[Content_Types].xml', 'xl/workbook.xml']),
};

const PNG: AllowedType = {
  format: EvidenceFileFormat.PNG,
  storedExtension: 'png',
  mimeType: 'image/png',
  matchesContent: (content) => startsWith(content, PNG_SIGNATURE),
};

const JPEG: AllowedType = {
  format: EvidenceFileFormat.JPG,
  storedExtension: 'jpg',
  mimeType: 'image/jpeg',
  matchesContent: (content) => startsWith(content, JPEG_SIGNATURE),
};

/** The only extensions accepted, in lower case. */
const ALLOWED_TYPES: Readonly<Record<string, AllowedType>> = {
  pdf: PDF,
  docx: DOCX,
  png: PNG,
  jpg: JPEG,
  jpeg: JPEG,
};

/** Extensions listed in messages and in the API documentation. */
export const ALLOWED_EVIDENCE_EXTENSIONS = Object.keys(ALLOWED_TYPES);

/** MIME type of each stored format, for the download. */
export const EVIDENCE_MIME_TYPES: Readonly<Record<EvidenceFileFormat, string>> =
  {
    [EvidenceFileFormat.PDF]: PDF.mimeType,
    [EvidenceFileFormat.WORD]: DOCX.mimeType,
    [EvidenceFileFormat.EXCEL]: XLSX.mimeType,
    [EvidenceFileFormat.PNG]: PNG.mimeType,
    [EvidenceFileFormat.JPG]: JPEG.mimeType,
  };

/** Extension of the stored file of each format. */
export const EVIDENCE_EXTENSIONS: Readonly<Record<EvidenceFileFormat, string>> =
  {
    [EvidenceFileFormat.PDF]: PDF.storedExtension,
    [EvidenceFileFormat.WORD]: DOCX.storedExtension,
    [EvidenceFileFormat.EXCEL]: XLSX.storedExtension,
    [EvidenceFileFormat.PNG]: PNG.storedExtension,
    [EvidenceFileFormat.JPG]: JPEG.storedExtension,
  };

/** What the client sent: the name, the declared MIME type and the bytes. */
export interface UploadedEvidenceFile {
  originalName: string;
  mimeType: string;
  content: Buffer;
}

export type EvidenceFileCheck =
  | { valid: true; format: EvidenceFileFormat }
  | { valid: false; problem: string };

/**
 * Accepts a file only when its extension is allowed, the declared MIME type is
 * the one of that extension and the first bytes are really of that type. The
 * three must agree, so renaming a file or lying about its type is not enough.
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
  if (!type.matchesContent(file.content)) {
    return {
      valid: false,
      problem: 'The content of the file does not match its extension.',
    };
  }

  return { valid: true, format: type.format };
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

function startsWith(content: Buffer, signature: Buffer): boolean {
  return (
    content.length >= signature.length &&
    content.subarray(0, signature.length).equals(signature)
  );
}

/**
 * A DOCX is a ZIP with the parts of a Word document and without macros. Only
 * the names of the entries are read: nothing is inflated, so a ZIP bomb costs
 * nothing.
 */
function isOfficeDocument(content: Buffer, required: string[]): boolean {
  if (!startsWith(content, ZIP_SIGNATURE)) return false;

  const names = new Set<string>();
  try {
    unzipSync(content, {
      filter: (entry) => {
        names.add(entry.name);
        // Throwing stops the reading at once; the catch rejects the file.
        if (names.size > DOCX_MAX_ENTRIES) throw new Error('Too many entries.');
        return false;
      },
    });
  } catch {
    // A damaged or oversized archive is not a valid document: the caller
    // answers 400, so the error is not lost.
    return false;
  }
  return (
    required.every((part) => names.has(part)) &&
    ![...names].some((name) => DOCX_MACRO_PART.test(name))
  );
}
