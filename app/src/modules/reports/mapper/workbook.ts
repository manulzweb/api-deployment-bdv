// cspell:words openxmlformats officedocument spreadsheetml
// cspell:ignore fflate numFmtId fontId fillId borderId cellXfs autoFilter sheetData inlineStr rels
import { Zip, ZipDeflate, unzipSync, strToU8, strFromU8 } from 'fflate';
import {
  buildXlsx,
  toSafeCellText,
} from '../../../common/utils/xlsx-writer.js';
import { ReportType } from '../../../common/enums/index.js';
import { REPORT_SHEET_MAX_ROWS } from '../../../config/report-exports.js';
import type { ReportFilters } from '../reports.types.js';
import { addLogo, drawing } from './logo.js';
const xml = (v: string) =>
  toSafeCellText(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
const titles: Record<ReportType, string> = {
  COMPLIANCE: 'Cumplimiento',
  GRADES: 'Notas',
  RISK: 'Riesgo',
  CONDONATION_PLANS: 'Planes de condonación',
};
const base = [
  'Nombre',
  'Documento',
  'IES',
  'Programa',
  'Convocatoria',
  'Sexo',
  'Periodo',
];
const academic = [
  'Semestre',
  'Nota final',
  'Normalizada',
  'Estado académico',
  'Asistencia',
  'Fecha de seguimiento',
];
const plans = [
  'Modalidad',
  'Estado del plan',
  'Horas',
  'Fecha de aprobación',
  'Evidencias',
  'Observaciones',
];
function headings(type: ReportFilters['reportType']) {
  if (type === ReportType.CONDONATION_PLANS)
    return [
      ...base,
      'Plan',
      'Año',
      'Fecha inicial',
      'Fecha final',
      'Objetivos',
      ...plans,
    ];
  if (type === ReportType.COMPLIANCE)
    return [
      ...base,
      ...academic,
      'Autorreportes',
      'Fechas y tendencias',
      ...plans,
    ];
  return [
    ...base,
    ...academic,
    ...Array.from({ length: 6 }, (_, i) => 'Corte ' + String(i + 1)),
    'Riesgo',
    'Tendencia',
  ];
}
function cell(value: unknown, key: string) {
  if (value === null) return '<c/>';
  if (typeof value === 'number')
    return `<c s="${key === 'Asistencia' ? 2 : 3}"><v>${value}</v></c>`;
  if (typeof value !== 'string') throw new Error('Invalid report cell.');
  if (key.startsWith('Fecha ') && /^\d{4}-\d{2}-\d{2}$/.test(value))
    return `<c s="4"><v>${Date.parse(value) / 86400000 + 25569}</v></c>`;
  return `<c t="inlineStr" s="${key ? '0' : '1'}"><is><t>${xml(value)}</t></is></c>`;
}
const styles =
  '<cellXfs count="5">' +
  [0, 0, 10, 2, 14]
    .map(
      (fmt, i) =>
        `<xf numFmtId="${fmt}" fontId="${i === 1 ? 1 : 0}" fillId="0" borderId="0" applyNumberFormat="1"/>`,
    )
    .join('') +
  '</cellXfs>';
/** Compress rows incrementally. Only compressed bytes and one database batch stay in memory. */
export function workbook(
  filters: ReportFilters,
  name: string,
  sheetLimit = REPORT_SHEET_MAX_ROWS,
) {
  const headers = headings(filters.reportType);
  const parts: Buffer[] = [];
  const zip = new Zip((error, data) => {
    if (error) throw error;
    parts.push(Buffer.from(data));
  });
  function entry(path: string) {
    const file = new ZipDeflate(path);
    zip.add(file);
    return file;
  }
  const files = unzipSync(
    buildXlsx({ name: titles[filters.reportType], header: [], rows: [] }),
  );
  const path = 'xl/worksheets/sheet1.xml';
  addLogo(files);
  const types = '[Content_Types].xml';
  files[types] = strToU8(
    strFromU8(files[types]).replace(
      '</Types>',
      '<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>',
    ),
  );
  function metadata() {
    for (const [key, data] of Object.entries(files)) {
      if (key === path) continue;
      const body =
        key === 'xl/styles.xml'
          ? strToU8(
              strFromU8(data)
                .replace('fonts count="1"', 'fonts count="2"')
                .replace(
                  '</fonts>',
                  '<font><b/><color rgb="FF006962"/><sz val="12"/><name val="Arial"/></font></fonts>',
                )
                .replace(/<cellXfs.*?<\/cellXfs>/, styles),
            )
          : data;
      entry(key).push(body, true);
    }
  }
  let sheet = entry(path);
  let page = 1;
  let used = 0;
  const write = (s: string) => sheet.push(strToU8(s));
  const date = new Date().toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
  });
  const col = String.fromCharCode(64 + headers.length);
  function start() {
    write(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="${headers.length}" width="24" customWidth="1"/></cols><sheetData><row>${cell('Beca de tu Vida · ' + titles[filters.reportType] + ' · ' + date, '')}</row><row>${cell(JSON.stringify(filters), '')}</row><row>${headers.map((h) => cell(h, '')).join('')}</row>`,
    );
  }
  function nextSheet() {
    page++;
    used = 0;
    const filename = 'sheet' + String(page) + '.xml';
    sheet = entry('xl/worksheets/' + filename);
    const id = 'rId' + String(page + 1);
    function append(key: string, tag: string, xml: string) {
      files[key] = strToU8(strFromU8(files[key]).replace(tag, xml + tag));
    }
    append(
      'xl/workbook.xml',
      '</sheets>',
      `<sheet name="Parte ${page}" sheetId="${page}" r:id="${id}"/>`,
    );
    append(
      'xl/_rels/workbook.xml.rels',
      '</Relationships>',
      `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/${filename}"/>`,
    );
    append(
      types,
      '</Types>',
      `<Override PartName="/xl/worksheets/${filename}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    );
    files['xl/worksheets/_rels/' + filename + '.rels'] =
      files['xl/worksheets/_rels/sheet1.xml.rels'];
    start();
  }
  start();
  function closeSheet() {
    const footer = xml(name.replaceAll('&', '&&'));
    sheet.push(
      strToU8(
        `</sheetData><autoFilter ref="A3:${col}${used + 3}"/><headerFooter><oddFooter>&amp;L${footer}&amp;R&amp;P / &amp;N</oddFooter></headerFooter>${drawing}</worksheet>`,
      ),
      true,
    );
  }
  let count = 0;
  return {
    add(row: unknown[]) {
      if (used === sheetLimit) {
        closeSheet();
        nextSheet();
      }
      count++;
      used++;
      if (row.length !== headers.length)
        throw new Error('Invalid worksheet dimensions.');
      write(
        '<row>' + row.map((v, i) => cell(v, headers[i])).join('') + '</row>',
      );
    },
    finish() {
      closeSheet();
      metadata();
      zip.end();
      return { count, bytes: Buffer.concat(parts) };
    },
  };
}
