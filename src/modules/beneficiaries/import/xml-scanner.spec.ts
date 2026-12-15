// cspell:words apos
import { describe, expect, it } from 'vitest';
import { WorkbookFormatError } from './workbook-format.error.js';
import { scanXml } from './xml-scanner.js';

const collect = (xml: string) => {
  const events: string[] = [];
  scanXml(xml, {
    open: (name, attributes) =>
      events.push(`open ${name} ${JSON.stringify(attributes)}`),
    text: (text) => events.push(`text ${text}`),
    close: (name) => events.push(`close ${name}`),
  });
  return events;
};

describe('scanXml', () => {
  it('reports elements, attributes and text without namespace prefixes', () => {
    expect(
      collect('<?xml version="1.0"?><x:row r="2"><c t=\'s\'>v</c><e/></x:row>'),
    ).toEqual([
      'open row {"r":"2"}',
      'open c {"t":"s"}',
      'text v',
      'close c',
      'open e {}',
      'close e',
      'close row',
    ]);
  });

  it('decodes entities in text and attributes', () => {
    expect(
      collect('<t a="&quot;&#65;&#x42;">a &amp; b &lt;c&gt; &apos;</t>'),
    ).toEqual(['open t {"a":"\\"AB"}', "text a & b <c> '", 'close t']);
  });

  it('keeps a ">" inside a quoted attribute and reads CDATA as text', () => {
    expect(collect('<t a="1>2"><![CDATA[<raw>]]></t>')).toEqual([
      'open t {"a":"1>2"}',
      'text <raw>',
      'close t',
    ]);
  });

  it('accepts attribute names that exist on Object.prototype', () => {
    expect(collect('<a constructor="1" __proto__="2"/>')).toEqual([
      'open a {"constructor":"1","__proto__":"2"}',
      'close a',
    ]);
  });

  it('accepts whitespace and declarations around the root', () => {
    expect(collect('<?xml version="1.0"?>\n<a/>\n')).toEqual([
      'open a {}',
      'close a',
    ]);
  });

  it('skips comments', () => {
    expect(collect('<t><!-- <ignored/> --></t>')).toEqual([
      'open t {}',
      'close t',
    ]);
  });

  it.each([
    ['a document type declaration', '<!DOCTYPE t [<!ENTITY x "y">]><t>&x;</t>'],
    ['an unknown entity', '<t>&custom;</t>'],
    ['an unterminated tag', '<t a="1"'],
    ['an unterminated comment', '<t><!-- never closed'],
    ['a code point outside Unicode', '<t>&#x110000;</t>'],
    ['unbalanced tags', '<a><b></a></b>'],
    ['an element left open', '<a><b/>'],
    ['a closing tag without opening', '<a/></a>'],
    ['two root elements', '<a/><b/>'],
    ['text outside the root', 'x<a/>'],
    ['no root element', '<?xml version="1.0"?>'],
    ['CDATA outside the root', '<![CDATA[x]]><a/>'],
    ['an invalid element name', '<1a/>'],
    ['an attribute without value', '<a b/>'],
    ['an attribute without quotes', '<a b=c/>'],
    ['attributes without a space between them', '<a b="1"c="2"/>'],
    ['a repeated attribute', '<a b="1" b="2"/>'],
    ['a "<" inside an attribute value', '<a b="x<y"/>'],
    ['a bare ampersand', '<a>fish & chips</a>'],
    [
      'an element with more than 64 attributes',
      `<a${Array.from({ length: 65 }, (_, i) => ` x${i}="1"`).join('')}/>`,
    ],
    ['"]]>" in text', '<a>x ]]> y</a>'],
  ])('rejects %s', (_case, xml) => {
    expect(() => collect(xml)).toThrow(WorkbookFormatError);
  });
});
