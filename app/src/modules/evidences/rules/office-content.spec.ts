// cspell:words fflate instr DDEAUTO embeddings activeX aFChunk BIFF
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  buildCompoundFile,
  legacyExcelFile,
  legacyWordFile,
  wordDocumentStream,
  workbookStream,
} from '../../../../test/support/compound-file-builder.js';
import { checkLegacyOffice, checkOpenXml } from './office-content.js';

const FIXTURES = resolve(
  import.meta.dirname,
  '../../../../test/fixtures/evidences',
);

const RELS_NS =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function zip(parts: Record<string, string | Uint8Array>): Buffer {
  return Buffer.from(
    zipSync(
      Object.fromEntries(
        Object.entries(parts).map(([name, value]) => [
          name,
          typeof value === 'string' ? strToU8(value) : value,
        ]),
      ),
    ),
  );
}

const CONTENT_TYPES =
  '<Types><Default Extension="xml" ContentType="application/xml"/></Types>';

function docx(document = '<w:document/>', extra: Record<string, string> = {}) {
  return zip({
    '[Content_Types].xml': CONTENT_TYPES,
    'word/document.xml': document,
    ...extra,
  });
}

function xlsx(sheet = '<worksheet/>', extra: Record<string, string> = {}) {
  return zip({
    '[Content_Types].xml': CONTENT_TYPES,
    'xl/workbook.xml': '<workbook/>',
    'xl/worksheets/sheet1.xml': sheet,
    ...extra,
  });
}

function relationship(type: string, target: string, external = false) {
  return `<Relationships><Relationship Id="r1" Type="${RELS_NS}/${type}" Target="${target}"${external ? ' TargetMode="External"' : ''}/></Relationships>`;
}

/** The text of a field split over runs, as Word stores it. */
const fieldRuns = (...codes: string[]) =>
  `<w:document><w:body><w:p>${codes
    .map(
      (code) =>
        `<w:r><w:instrText xml:space="preserve">${code}</w:instrText></w:r>`,
    )
    .join('')}</w:p></w:body></w:document>`;

const ok = { ok: true };
const refusedWith = (problem: RegExp) => ({
  ok: false,
  problem: expect.stringMatching(problem),
});

describe('checkOpenXml', () => {
  it('accepts clean documents with hyperlinks and fields', () => {
    expect(
      checkOpenXml(
        docx(fieldRuns(' PAGE '), {
          'word/_rels/document.xml.rels': relationship(
            'hyperlink',
            'https://example.com',
            true,
          ),
        }),
        'word',
      ),
    ).toEqual(ok);
    expect(
      checkOpenXml(xlsx('<worksheet><f>SUM(A1:A2)</f></worksheet>'), 'excel'),
    ).toEqual(ok);
  });

  it('refuses a ZIP of another kind', () => {
    expect(checkOpenXml(xlsx(), 'word')).toMatchObject(
      refusedWith(/does not match/),
    );
    expect(checkOpenXml(Buffer.from('PK'), 'word')).toMatchObject(
      refusedWith(/does not match/),
    );
  });

  it.each([
    ['word/vbaData.xml', /macros/],
    ['word/embeddings/oleObject1.bin', /embedded objects/],
    ['word/embeddings/package.zip', /embedded objects/],
    ['word/activeX/activeX1.xml', /ActiveX/],
  ])('refuses a document with %s', (part, problem) => {
    expect(
      checkOpenXml(docx(undefined, { [part]: 'x' }), 'word'),
    ).toMatchObject(refusedWith(problem));
  });

  it('refuses workbooks with links to other workbooks or macro sheets', () => {
    expect(
      checkOpenXml(
        xlsx(undefined, { 'xl/externalLinks/externalLink1.xml': '<ddeLink/>' }),
        'excel',
      ),
    ).toMatchObject(refusedWith(/links to other workbooks/));
    expect(
      checkOpenXml(
        xlsx(undefined, { 'xl/macrosheets/sheet1.xml': '<xm/>' }),
        'excel',
      ),
    ).toMatchObject(refusedWith(/Excel 4.0 macros/));
  });

  it('refuses a macro-enabled package renamed as .docx', () => {
    const macroEnabled = zip({
      '[Content_Types].xml':
        '<Types><Override PartName="/word/document.xml" ContentType="application/vnd.ms-word.document.macroEnabled.main+xml"/></Types>',
      'word/document.xml': '<w:document/>',
    });

    expect(checkOpenXml(macroEnabled, 'word')).toMatchObject(
      refusedWith(/macros/),
    );
  });

  it('refuses a remote template and an attached document', () => {
    expect(
      checkOpenXml(
        docx(undefined, {
          'word/_rels/settings.xml.rels': relationship(
            'attachedTemplate',
            'http://evil/t.dotm',
            true,
          ),
        }),
        'word',
      ),
    ).toMatchObject(refusedWith(/external references/));
    expect(
      checkOpenXml(
        docx(undefined, {
          'word/_rels/document.xml.rels': relationship('aFChunk', 'chunk.mht'),
        }),
        'word',
      ),
    ).toMatchObject(refusedWith(/attached documents/));
  });

  it.each([
    [
      'a DDEAUTO field',
      fieldRuns(' DDEAUTO c:\\\\windows\\\\system32\\\\cmd.exe "/k calc" '),
    ],
    ['a field split over runs', fieldRuns(' DD', 'EAUTO c:\\\\a.exe ')],
    [
      'a field written with character references',
      fieldRuns(' &#68;DE c:\\\\a.exe '),
    ],
    [
      'a simple field',
      '<w:document><w:fldSimple w:instr=" DDE cmd /c calc "/></w:document>',
    ],
  ])('refuses %s', (_case, document) => {
    expect(checkOpenXml(docx(document), 'word')).toMatchObject(
      refusedWith(/DDE fields/),
    );
  });

  it('refuses a DDE formula', () => {
    expect(
      checkOpenXml(
        xlsx(`<worksheet><f>cmd|' /C calc'!A0</f></worksheet>`),
        'excel',
      ),
    ).toMatchObject(refusedWith(/DDE formulas/));
  });

  it('refuses a part too large to inspect', () => {
    const large = docx(
      `<w:document>${' '.repeat(17 * 1024 * 1024)}</w:document>`,
    );

    expect(checkOpenXml(large, 'word')).toMatchObject(refusedWith(/too large/));
  });
});

describe('checkLegacyOffice', () => {
  it('accepts clean documents and real files', () => {
    expect(checkLegacyOffice(legacyWordFile(), 'word')).toEqual(ok);
    expect(checkLegacyOffice(legacyExcelFile([0, 0x02]), 'excel')).toEqual(ok);
    expect(
      checkLegacyOffice(readFileSync(resolve(FIXTURES, 'note.doc')), 'word'),
    ).toEqual(ok);
    expect(
      checkLegacyOffice(readFileSync(resolve(FIXTURES, 'sheet.xls')), 'excel'),
    ).toEqual(ok);
  });

  it('refuses a compound file of another kind or without a Word header', () => {
    expect(checkLegacyOffice(legacyExcelFile(), 'word')).toMatchObject(
      refusedWith(/does not match/),
    );
    expect(
      checkLegacyOffice(
        buildCompoundFile([
          { name: 'WordDocument', content: Buffer.alloc(64) },
        ]),
        'word',
      ),
    ).toMatchObject(refusedWith(/does not match/));
  });

  it.each([
    ['ObjectPool', /embedded objects/],
    ['\u0001Ole10Native', /embedded objects/],
    ['Macros', /macros/],
    ['EncryptedPackage', /Encrypted/],
  ])('refuses a Word document with %s', (entry, problem) => {
    const file = buildCompoundFile([
      { name: 'WordDocument', content: wordDocumentStream() },
      entry,
    ]);

    expect(checkLegacyOffice(file, 'word')).toMatchObject(refusedWith(problem));
  });

  it('refuses an embedded object in a workbook', () => {
    const file = buildCompoundFile([
      { name: 'Workbook', content: workbookStream() },
      'MBD0001A2B3',
    ]);

    expect(checkLegacyOffice(file, 'excel')).toMatchObject(
      refusedWith(/embedded objects/),
    );
  });

  it('refuses DDE fields in 8-bit and in UTF-16 text', () => {
    expect(
      checkLegacyOffice(
        legacyWordFile('Hi \u0013 DDEAUTO cmd \u0014x\u0015'),
        'word',
      ),
    ).toMatchObject(refusedWith(/DDE fields/));
    const utf16 = Buffer.concat([
      wordDocumentStream(''),
      Buffer.from('\u0013 DDE cmd', 'utf16le'),
    ]);
    expect(
      checkLegacyOffice(
        buildCompoundFile([{ name: 'WordDocument', content: utf16 }]),
        'word',
      ),
    ).toMatchObject(refusedWith(/DDE fields/));
  });

  it('refuses encrypted documents and workbooks', () => {
    expect(
      checkLegacyOffice(
        buildCompoundFile([
          { name: 'WordDocument', content: wordDocumentStream('x', true) },
        ]),
        'word',
      ),
    ).toMatchObject(refusedWith(/Encrypted/));
    expect(
      checkLegacyOffice(
        buildCompoundFile([
          { name: 'Workbook', content: workbookStream([0], true) },
        ]),
        'excel',
      ),
    ).toMatchObject(refusedWith(/Encrypted/));
  });

  it.each([
    [0x01, 'an Excel 4.0 macro sheet'],
    [0x06, 'a VBA module sheet'],
  ])('refuses a workbook with sheet type %i (%s)', (type) => {
    expect(
      checkLegacyOffice(legacyExcelFile([0, type]), 'excel'),
    ).toMatchObject(refusedWith(/Excel 4.0 macros/));
  });
});
