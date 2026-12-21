// cspell:words fflate openxmlformats officedocument wordprocessingml spreadsheetml msword VBAPROJECT
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  buildCompoundFile,
  legacyExcelFile,
  legacyWordFile,
  workbookStream,
} from '../../../../test/support/compound-file-builder.js';
import { EvidenceFileFormat } from '../../../common/enums/index.js';
import { checkEvidenceFile, storedFileType } from './evidence-file.js';

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DOC_MIME = 'application/msword';
const XLS_MIME = 'application/vnd.ms-excel';

/** Written by LibreOffice from synthetic text, as real legacy files. */
const FIXTURES = resolve(
  import.meta.dirname,
  '../../../../test/fixtures/evidences',
);
const realDoc = readFileSync(resolve(FIXTURES, 'note.doc'));
const realXls = readFileSync(resolve(FIXTURES, 'sheet.xls'));

const pdf = Buffer.from('%PDF-1.7\n...');
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]);

function zip(entries: string[]): Buffer {
  return Buffer.from(
    zipSync(Object.fromEntries(entries.map((name) => [name, strToU8('x')]))),
  );
}

const docx = zip(['[Content_Types].xml', 'word/document.xml']);
const xlsx = zip(['[Content_Types].xml', 'xl/workbook.xml']);
const doc = legacyWordFile();
const xls = legacyExcelFile();

describe('checkEvidenceFile', () => {
  it.each([
    ['report.pdf', 'application/pdf', pdf, EvidenceFileFormat.PDF],
    ['REPORT.PDF', 'Application/PDF', pdf, EvidenceFileFormat.PDF],
    ['notes.docx', DOCX_MIME, docx, EvidenceFileFormat.WORD],
    ['scan.png', 'image/png', png, EvidenceFileFormat.PNG],
    ['photo.jpg', 'image/jpeg', jpeg, EvidenceFileFormat.JPG],
    ['photo.jpeg', 'image/jpeg', jpeg, EvidenceFileFormat.JPG],
    ['old.doc', DOC_MIME, doc, EvidenceFileFormat.WORD],
    ['note.doc', DOC_MIME, realDoc, EvidenceFileFormat.WORD],
    ['grades.xlsx', XLSX_MIME, xlsx, EvidenceFileFormat.EXCEL],
    ['old.xls', XLS_MIME, xls, EvidenceFileFormat.EXCEL],
    ['sheet.xls', XLS_MIME, realXls, EvidenceFileFormat.EXCEL],
    [
      'old97.xls',
      XLS_MIME,
      buildCompoundFile([{ name: 'Book', content: workbookStream() }]),
      EvidenceFileFormat.EXCEL,
    ],
    [
      'large.xls',
      XLS_MIME,
      buildCompoundFile([{ name: 'Workbook', content: workbookStream() }], {
        fatSectors: 110,
      }),
      EvidenceFileFormat.EXCEL,
    ],
  ])('accepts %s sent as %s', (originalName, mimeType, content, format) => {
    expect(checkEvidenceFile({ originalName, mimeType, content })).toEqual({
      valid: true,
      format,
      storedExtension: originalName
        .slice(originalName.lastIndexOf('.') + 1)
        .toLowerCase()
        .replace('jpeg', 'jpg'),
    });
  });

  it.each([
    ['an extension outside the list', 'run.exe', 'application/pdf', pdf],
    ['a PDF named as a legacy Word document', 'old.doc', DOC_MIME, pdf],
    ['a workbook named as a Word document', 'a.doc', DOC_MIME, xls],
    ['a Word document named as a workbook', 'a.xls', XLS_MIME, doc],
    ['a legacy workbook named as XLSX', 'a.xlsx', XLSX_MIME, xls],
    ['a ZIP that is not a workbook', 'a.xlsx', XLSX_MIME, docx],
    [
      'a legacy Word document with macros',
      'a.doc',
      DOC_MIME,
      buildCompoundFile(['WordDocument', 'Macros', 'VBA', '_VBA_PROJECT']),
    ],
    [
      'a legacy workbook with macros',
      'a.xls',
      XLS_MIME,
      buildCompoundFile(['Workbook', '_VBA_PROJECT_CUR', 'VBA']),
    ],
    [
      'an encrypted package',
      'a.xls',
      XLS_MIME,
      buildCompoundFile(['Workbook', 'EncryptedPackage']),
    ],
    [
      'a workbook with macros',
      'a.xlsx',
      XLSX_MIME,
      zip(['[Content_Types].xml', 'xl/workbook.xml', 'xl/vbaProject.bin']),
    ],
    ['a truncated compound file', 'a.doc', DOC_MIME, doc.subarray(0, 600)],
    [
      'a text file named as a workbook',
      'a.xls',
      XLS_MIME,
      Buffer.from('a,b\n'),
    ],
    ['a file without extension', 'report', 'application/pdf', pdf],
    ['a double extension', 'report.pdf.html', 'text/html', pdf],
    ['a MIME type of another extension', 'report.pdf', 'image/png', pdf],
    [
      'a renamed executable',
      'report.pdf',
      'application/pdf',
      Buffer.from('MZ'),
    ],
    ['a PNG named as JPEG', 'photo.jpg', 'image/jpeg', png],
    ['a ZIP that is not a Word document', 'a.docx', DOCX_MIME, zip(['a.txt'])],
    [
      'a Word document with macros',
      'a.docx',
      DOCX_MIME,
      zip(['[Content_Types].xml', 'word/document.xml', 'word/vbaProject.bin']),
    ],
    [
      'a Word document with macros in another folder',
      'a.docx',
      DOCX_MIME,
      zip([
        '[Content_Types].xml',
        'word/document.xml',
        'custom/VBAPROJECT.BIN',
      ]),
    ],
    [
      'an archive with too many entries',
      'a.docx',
      DOCX_MIME,
      zip([
        '[Content_Types].xml',
        'word/document.xml',
        ...Array.from({ length: 1000 }, (_, i) => `word/part${i}.xml`),
      ]),
    ],
    ['a damaged ZIP', 'a.docx', DOCX_MIME, Buffer.from([0x50, 0x4b, 3, 4, 0])],
    ['an empty file', 'report.pdf', 'application/pdf', Buffer.alloc(0)],
  ])('rejects %s', (_case, originalName, mimeType, content) => {
    expect(
      checkEvidenceFile({ originalName, mimeType, content }),
    ).toMatchObject({ valid: false });
  });
});

describe('storedFileType', () => {
  it.each([
    ['id.doc', EvidenceFileFormat.WORD, 'doc', DOC_MIME],
    ['id.docx', EvidenceFileFormat.WORD, 'docx', DOCX_MIME],
    ['id.xls', EvidenceFileFormat.EXCEL, 'xls', XLS_MIME],
    ['id.xlsx', EvidenceFileFormat.EXCEL, 'xlsx', XLSX_MIME],
    ['id.jpg', EvidenceFileFormat.JPG, 'jpg', 'image/jpeg'],
    // A name without a known extension falls back to its format.
    ['id', EvidenceFileFormat.WORD, 'docx', DOCX_MIME],
  ])('serves %s as .%s', (name, format, extension, mimeType) => {
    expect(storedFileType(name, format)).toEqual({ extension, mimeType });
  });
});
