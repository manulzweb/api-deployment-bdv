// cspell:words fflate
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ReportType } from '../../../common/enums/index.js';
import {
  SELF_REPORT_NOT_SUBMITTED,
  type ReportFilterNames,
  type ReportFilters,
} from '../reports.types.js';
import { REPORT_COLUMNS, reportFilterLabels } from './report-columns.js';
import { reportWorkbook } from './report-workbook.js';

const NO_NAMES: ReportFilterNames = {
  period: null,
  ies: null,
  program: null,
  beneficiary: null,
  missingIes: [],
};

function sheetOf(filters: ReportFilters, row: unknown[]): string {
  const book = reportWorkbook({
    filters,
    filterNames: {
      ...NO_NAMES,
      period: '2026-1',
      ies: 'Universidad del Norte',
    },
    requester: 'Ana Pérez',
    generatedAt: new Date('2026-12-21T15:00:00.000Z'),
  });
  book.add(row);
  return strFromU8(
    unzipSync(book.finish().bytes)['xl/worksheets/sheet1.xml'] ??
      new Uint8Array(),
  );
}

function emptyRow(type: ReportType): unknown[] {
  return Array<null>(REPORT_COLUMNS[type].length).fill(null);
}

describe('reportWorkbook', () => {
  it('titles the report and shows the filters by name, in Spanish', () => {
    const sheet = sheetOf(
      {
        reportType: ReportType.RISK,
        periodId: 'period-1',
        iesId: 'ies-a',
        sex: 'FEMALE',
      },
      emptyRow(ReportType.RISK),
    );

    expect(sheet).toContain('Beca de tu Vida — Riesgo');
    expect(sheet).toContain(
      'Filtros: Periodo: 2026-1 · IES: Universidad del Norte · Sexo: Femenino',
    );
    expect(sheet).toContain('Riesgo de proyecto de vida');
  });

  it('marks a student without self-reports as «No diligenció»', () => {
    const row = emptyRow(ReportType.COMPLIANCE);
    const status = REPORT_COLUMNS[ReportType.COMPLIANCE].findIndex(
      ({ header }) => header === 'Estado del autorreporte',
    );
    row[status] = SELF_REPORT_NOT_SUBMITTED;

    expect(sheetOf({ reportType: ReportType.COMPLIANCE }, row)).toContain(
      'No diligenció',
    );
  });

  it('shows every cutoff in the risk report and every date of the self-reports', () => {
    const headers = (type: ReportType) =>
      REPORT_COLUMNS[type].map(({ header }) => header);

    expect(headers(ReportType.RISK)).toEqual(
      expect.arrayContaining(['Corte 1', 'Corte 4', 'Corte 6']),
    );
    expect(headers(ReportType.COMPLIANCE)).toEqual(
      expect.arrayContaining([
        'Nota normalizada',
        'Fechas de los autorreportes',
      ]),
    );
  });

  it('has no objectives column in the plans report', () => {
    const headers = REPORT_COLUMNS[ReportType.CONDONATION_PLANS].map(
      ({ header }) => header,
    );
    expect(headers).not.toContain('Objetivos');
  });
});

describe('reportFilterLabels', () => {
  it('warns which IES the report lacks', () => {
    expect(
      reportFilterLabels(
        { reportType: ReportType.GRADES },
        { ...NO_NAMES, missingIes: ['Norte', 'Sur'] },
      ),
    ).toEqual([{ label: 'DATOS INCOMPLETOS, faltan', value: 'Norte, Sur' }]);
  });

  it('falls back to the id when the name is unknown and skips empty filters', () => {
    expect(
      reportFilterLabels(
        {
          reportType: ReportType.GRADES,
          programId: 'prog-1',
          cohortYear: 2024,
        },
        NO_NAMES,
      ),
    ).toEqual([
      { label: 'Programa', value: 'prog-1' },
      { label: 'Convocatoria', value: '2024' },
    ]);
  });
});
