import {
  institutionalWorkbook,
  type InstitutionalWorkbook,
} from '../../../common/utils/institutional-workbook.js';
import type { ReportFilterNames, ReportFilters } from '../reports.types.js';
import {
  REPORT_COLUMNS,
  REPORT_TITLES,
  reportFilterLabels,
} from './report-columns.js';

/** What the heading of a report shows besides its rows. */
export interface ReportWorkbookHeading {
  filters: ReportFilters;
  filterNames: ReportFilterNames;
  requester: string;
  generatedAt: Date;
}

/** The institutional workbook of one report, with its columns and heading. */
export function reportWorkbook(
  heading: ReportWorkbookHeading,
  sheetMaxRows?: number,
): InstitutionalWorkbook {
  const type = heading.filters.reportType;
  return institutionalWorkbook(
    {
      title: REPORT_TITLES[type],
      filters: reportFilterLabels(heading.filters, heading.filterNames),
      requester: heading.requester,
      generatedAt: heading.generatedAt,
    },
    REPORT_COLUMNS[type],
    sheetMaxRows,
  );
}
