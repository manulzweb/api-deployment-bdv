// cspell:words fflate prst
// cspell:ignore alcaldia openxmlformats drawingml spreadsheetDrawing oneCellAnchor cNvPr nvPicPr blipFill spPr xfrm prstGeom avLst rowOff colOff rels cNvPicPr fillRect clientData
import { readFileSync } from 'node:fs';
import { strToU8 } from 'fflate';
const root = 'http://schemas.openxmlformats.org';
const rel = root + '/officeDocument/2006/relationships';
const draw = root + '/drawingml/2006';
function relation(type: string, target: string) {
  return strToU8(
    `<Relationships xmlns="${root}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`,
  );
}
export const drawing = `<drawing xmlns:r="${rel}" r:id="rId1"/>`;
export function addLogo(files: Record<string, Uint8Array>) {
  files['xl/media/image1.png'] = readFileSync(
    new URL('../../../images/logo_alcaldia.png', import.meta.url),
  );
  files['xl/worksheets/_rels/sheet1.xml.rels'] = relation(
    'drawing',
    '../drawings/drawing1.xml',
  );
  files['xl/drawings/_rels/drawing1.xml.rels'] = relation(
    'image',
    '../media/image1.png',
  );
  files['xl/drawings/drawing1.xml'] =
    strToU8(`<wsDr xmlns="${draw}/spreadsheetDrawing" xmlns:a="${draw}/main" xmlns:r="${rel}">
 <oneCellAnchor><from><col>7</col><colOff>0</colOff><row>0</row><rowOff>0</rowOff></from><ext cx="390000" cy="370000"/>
 <pic><nvPicPr><cNvPr id="1" name="Logo"/><cNvPicPr/></nvPicPr><blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></blipFill>
 <spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></spPr></pic><clientData/></oneCellAnchor></wsDr>`);
}
