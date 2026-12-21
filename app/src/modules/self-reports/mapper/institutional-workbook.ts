import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { readFileSync } from 'node:fs';
const root = 'http://schemas.openxmlformats.org';
const rel = root + '/officeDocument/2006/relationships';
const draw = root + '/drawingml/2006';
function relationship(type: string, target: string) {
  return strToU8(
    '<Relationships xmlns="' +
      root +
      '/package/2006/relationships"><Relationship Id="rId1" Type="' +
      rel +
      '/' +
      type +
      '" Target="' +
      target +
      '"/></Relationships>',
  );
}

/** Embed the institutional image in the taller metadata row, above the headers. */
export function institutionalWorkbook(book: Uint8Array) {
  const parts = unzipSync(book);
  const sheet = 'xl/worksheets/sheet1.xml';
  const types = '[Content_Types].xml';
  parts[types] = strToU8(
    strFromU8(parts[types]).replace(
      '</Types>',
      '<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>',
    ),
  );
  parts[sheet] = strToU8(
    strFromU8(parts[sheet])
      .replace(
        '<sheetData>',
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="2" width="38" customWidth="1"/><col min="3" max="3" width="48" customWidth="1"/><col min="4" max="6" width="30" customWidth="1"/><col min="7" max="16384" width="44" customWidth="1"/></cols><sheetData>',
      )
      .replace('<row r="1">', '<row r="1" ht="52" customHeight="1">')
      .replace(
        '</worksheet>',
        '<drawing xmlns:r="' + rel + '" r:id="rId1"/></worksheet>',
      ),
  );
  parts['xl/media/image1.png'] = readFileSync(
    new URL('../../../images/logo_alcaldia.png', import.meta.url),
  );
  parts['xl/worksheets/_rels/sheet1.xml.rels'] = relationship(
    'drawing',
    '../drawings/drawing1.xml',
  );
  parts['xl/drawings/_rels/drawing1.xml.rels'] = relationship(
    'image',
    '../media/image1.png',
  );
  parts['xl/drawings/drawing1.xml'] = strToU8(
    '<wsDr xmlns="' +
      draw +
      '/spreadsheetDrawing" xmlns:a="' +
      draw +
      '/main" xmlns:r="' +
      rel +
      '"><oneCellAnchor><from><col>5</col><colOff>0</colOff><row>0</row><rowOff>0</rowOff></from><ext cx="585000" cy="555000"/><pic><nvPicPr><cNvPr id="1" name="Alcaldía"/><cNvPicPr/></nvPicPr><blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></blipFill><spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></spPr></pic><clientData/></oneCellAnchor></wsDr>',
  );
  return zipSync(parts);
}
