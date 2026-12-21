// cspell:words fflate
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ZipWriter } from './zip-writer.js';

/** General purpose flags of the local header and the central directory. */
function flagsOf(bytes: Uint8Array): { local: number; central: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const central = bytes.findIndex(
    (_, i) => view.getUint32(i, true) === 0x02014b50,
  );
  return {
    local: view.getUint16(6, true),
    central: view.getUint16(central + 8, true),
  };
}

describe('ZipWriter', () => {
  it('writes files pushed in pieces that any reader opens back', () => {
    const zip = new ZipWriter();
    const sheet = zip.open('sheet.xml');
    sheet.push(strToU8('<a>'));
    sheet.push(strToU8('ñ</a>'));
    sheet.end();
    zip.add('empty.txt', new Uint8Array(0));

    const files = unzipSync(zip.finish());

    expect(strFromU8(files['sheet.xml'] ?? new Uint8Array())).toBe('<a>ñ</a>');
    expect(files['empty.txt']).toHaveLength(0);
  });

  it('keeps the local header and the central directory consistent', () => {
    const zip = new ZipWriter();
    zip.add('a.txt', strToU8('a'));

    // Without a data descriptor in either, as LibreOffice requires.
    expect(flagsOf(zip.finish())).toEqual({ local: 0, central: 0 });
  });

  it('refuses to write to a closed file', () => {
    const entry = new ZipWriter().open('a.txt');
    entry.end();
    expect(() => entry.push(strToU8('late'))).toThrow(
      'Zip entry already closed.',
    );
  });
});
