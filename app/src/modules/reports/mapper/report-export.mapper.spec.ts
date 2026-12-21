import { describe, expect, it } from 'vitest';
import { ReportExportStatus, ReportType } from '../../../common/enums/index.js';
import type { ReportExport } from '../reports.types.js';
import { ReportExportMapper } from './report-export.mapper.js';

const PENDING: ReportExport = {
  id: 'export-1',
  status: ReportExportStatus.PENDING,
  filters: { reportType: ReportType.CONDONATION_PLANS, iesId: 'ies-a' },
  rowCount: null,
  createdAt: new Date('2026-12-18T15:00:00.000Z'),
  finishedAt: null,
};

describe('ReportExportMapper', () => {
  it('has no file URL until the export is ready', () => {
    expect(ReportExportMapper.toResponse(PENDING)).toEqual({
      id: 'export-1',
      status: 'PENDING',
      filters: PENDING.filters,
      rowCount: null,
      createdAt: '2026-12-18T15:00:00.000Z',
      finishedAt: null,
      fileUrl: null,
    });
  });

  it('points a ready export to its file', () => {
    const ready = {
      ...PENDING,
      status: ReportExportStatus.READY,
      rowCount: 12,
      finishedAt: new Date('2026-12-18T15:05:00.000Z'),
    };

    expect(ReportExportMapper.toResponse(ready)).toMatchObject({
      rowCount: 12,
      finishedAt: '2026-12-18T15:05:00.000Z',
      fileUrl: '/api/v1/report-exports/export-1/file',
    });
  });

  it('names the file after the report and the request date in Colombia', () => {
    // 02:00 UTC on the 19th is still the 18th in Bogota.
    const late = {
      ...PENDING,
      createdAt: new Date('2026-12-19T02:00:00.000Z'),
    };

    expect(ReportExportMapper.fileName(late)).toBe(
      'condonation_plans-2026-12-18.xlsx',
    );
  });
});
