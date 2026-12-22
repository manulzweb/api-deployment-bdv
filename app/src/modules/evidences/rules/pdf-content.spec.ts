// cspell:words ObjStm Decode XFA zlib
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { zlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { checkPdf } from './pdf-content.js';

const FIXTURES = resolve(
  import.meta.dirname,
  '../../../../test/fixtures/evidences',
);

/** A small PDF with the given objects between the header and the trailer. */
function pdf(...objects: (string | Buffer)[]): Buffer {
  return Buffer.concat([
    Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n'),
    ...objects.map((object) =>
      typeof object === 'string' ? Buffer.from(object, 'latin1') : object,
    ),
    Buffer.from('\ntrailer << /Root 1 0 R >>\n%%EOF\n'),
  ]);
}

/** An object stream holding `objects`, with its dictionary and filter. */
function objectStream(
  objects: string,
  { filter = '/FlateDecode', compress = true, eol = '\n' } = {},
): Buffer {
  const body = compress
    ? Buffer.from(zlibSync(Buffer.from(objects, 'latin1')))
    : Buffer.from(objects, 'latin1');
  return Buffer.concat([
    Buffer.from(
      `5 0 obj << /Type /ObjStm /N 1 /First 4 ${filter ? `/Filter ${filter}` : ''} /Length ${body.length} >>\nstream\n`,
    ),
    body,
    Buffer.from(`${eol}endstream endobj\n`),
  ]);
}

const accepted = (content: Buffer) =>
  expect(checkPdf(content)).toEqual({ ok: true });
const refused = (content: Buffer, problem: RegExp) =>
  expect(checkPdf(content)).toMatchObject({
    ok: false,
    problem: expect.stringMatching(problem),
  });

describe('checkPdf', () => {
  it('accepts a plain PDF and a real one', () => {
    accepted(pdf('3 0 obj << /Type /Page >> endobj'));
    accepted(readFileSync(resolve(FIXTURES, 'note.pdf')));
  });

  it('refuses a file that is not a PDF', () => {
    refused(Buffer.from('MZ binary'), /does not match/);
  });

  it.each([
    [
      'a JavaScript action',
      '<< /S /JavaScript /JS (app.alert(1)) >>',
      'JavaScript',
    ],
    [
      'a script hidden with #xx escapes',
      '<< /S /Java#53cript /J#53 (x) >>',
      'JavaScript',
    ],
    ['a launch action', '<< /S /Launch /F (cmd.exe) >>', 'Launch'],
    [
      'embedded files',
      '<< /Names << /EmbeddedFiles 9 0 R >> >>',
      'EmbeddedFiles',
    ],
    ['an XFA form', '<< /AcroForm << /XFA 9 0 R >> >>', 'XFA'],
    [
      'a form that sends data',
      '<< /S /SubmitForm /F (https://x) >>',
      'SubmitForm',
    ],
    [
      'a link to a remote document',
      '<< /S /GoToR /F (http://x/a.pdf) >>',
      'GoToR',
    ],
    ['rich media', '<< /Subtype /RichMedia >>', 'RichMedia'],
  ])('refuses %s', (_case, object, name) => {
    refused(pdf(`3 0 obj ${object} endobj`), new RegExp(`/${name}\\)`));
  });

  it('refuses a script hidden in a compressed object stream', () => {
    refused(
      pdf(objectStream('3 0 << /S /JavaScript /JS (x) >>')),
      /JavaScript/,
    );
    refused(
      pdf(objectStream('3 0 << /OpenAction << /JS (x) >> >>', { eol: '\r\n' })),
      /\/JS\)/,
    );
  });

  it('decodes the type of an object stream written with #xx escapes', () => {
    const hidden = objectStream('3 0 << /S /Launch >>')
      .toString('latin1')
      .replace('/ObjStm', '/Obj#53tm');

    refused(pdf(hidden), /Launch/);
  });

  it('accepts a clean compressed object stream', () => {
    accepted(pdf(objectStream('3 0 << /Type /Page /Contents 4 0 R >>')));
  });

  it('refuses object streams it cannot inflate or that inflate too much', () => {
    refused(
      pdf(
        objectStream('3 0 << >>', {
          filter: '/ASCIIHexDecode',
          compress: false,
        }),
      ),
      /cannot be inspected/,
    );
    refused(
      pdf(
        objectStream('3 0 << >>', { filter: '[/FlateDecode /ASCII85Decode]' }),
      ),
      /cannot be inspected/,
    );
    // About 40 KB that inflate to 40 MB: past the limit, it stops at once.
    const bomb = Buffer.concat([
      Buffer.from('5 0 obj << /Type /ObjStm /Filter /FlateDecode >>\nstream\n'),
      Buffer.from(zlibSync(new Uint8Array(40 * 1024 * 1024))),
      Buffer.from('\nendstream endobj\n'),
    ]);
    refused(pdf(bomb), /cannot be inspected/);
  });

  it('does not take short names in binary data for active content', () => {
    const image = Buffer.concat([
      Buffer.from('4 0 obj << /Subtype /Image /Length 12 >>\nstream\n'),
      Buffer.from([
        0xff, 0xd8, 0x2f, 0x4a, 0x53, 0x20, 0x2f, 0x58, 0x46, 0x41, 0x20, 0,
      ]),
      Buffer.from('\nendstream endobj\n'),
    ]);

    accepted(pdf(image));
  });

  it('checks an encrypted PDF and refuses it only with object streams', () => {
    const encrypt =
      '7 0 obj << /Filter /Standard /V 2 >> endobj\ntrailer << /Encrypt 7 0 R >>\n';

    accepted(pdf(encrypt));
    refused(pdf(encrypt, '3 0 obj << /S /JavaScript >> endobj'), /JavaScript/);
    refused(pdf(encrypt, objectStream('3 0 << >>')), /Encrypted PDF/);
  });
});
