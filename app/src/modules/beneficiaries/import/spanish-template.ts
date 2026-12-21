import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { buildXlsx } from '../../../common/utils/xlsx-writer.js';
import { IMPORT_COLUMNS } from './import-template.js';

export const labels = [
  'Nombre completo',
  'Número de documento',
  'Correo electrónico',
  'Teléfono',
  'Sexo',
  'Colegio de procedencia',
  'NIT de la IES',
  'Nombre del programa',
  'Semestre actual',
  'Fecha de ingreso',
  'Año de cohorte',
];

export function normalized(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function fieldName(value: string) {
  const key = normalized(value);
  if (key === 'id del programa') return 'programId';
  if (key === 'programa') return 'programId';
  return (
    IMPORT_COLUMNS[labels.findIndex((label) => normalized(label) === key)] ??
    value.trim()
  );
}

/** Keep identifiers as text when the user types into an empty template. */
export function template() {
  const files = unzipSync(
    buildXlsx({ name: 'Beneficiarios', header: labels, rows: [] }),
  );
  const styles = 'xl/styles.xml',
    sheet = 'xl/worksheets/sheet1.xml';
  files[styles] = strToU8(
    strFromU8(files[styles]).replace(
      '<cellXfs count="1"><xf/>',
      '<cellXfs count="2"><xf/><xf numFmtId="49" applyNumberFormat="1"/>',
    ),
  );
  const cols = IMPORT_COLUMNS.map(
    (field, index) =>
      '<col min="' +
      (index + 1) +
      '" max="' +
      (index + 1) +
      '" width="28" customWidth="1"' +
      (['documentNumber', 'phone', 'iesId'].includes(field)
        ? ' style="1"'
        : '') +
      '/>',
  ).join('');
  files[sheet] = strToU8(
    strFromU8(files[sheet]).replace(
      '<sheetData>',
      '<cols>' + cols + '</cols><sheetData>',
    ),
  );
  return zipSync(files);
}
