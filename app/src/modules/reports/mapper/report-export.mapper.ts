import { ReportExportStatus } from '../../../common/enums/index.js';
import type { ReportExportResponseDto } from '../dto/report-export-response.dto.js';
import type { ReportExport } from '../reports.types.js';

const PROGRAM_TIME_ZONE = 'America/Bogota';
/** `sv-SE` formats a date as YYYY-MM-DD. */
const ISO_DATE_LOCALE = 'sv-SE';

/** Maps report exports to what the API returns. */
export const ReportExportMapper = {
  /** Path of the file of an export. */
  filePath(id: string): string {
    return `/api/v1/report-exports/${id}/file`;
  },

  toResponse(reportExport: ReportExport): ReportExportResponseDto {
    return {
      id: reportExport.id,
      status: reportExport.status,
      filters: reportExport.filters,
      rowCount: reportExport.rowCount,
      createdAt: reportExport.createdAt.toISOString(),
      finishedAt: reportExport.finishedAt?.toISOString() ?? null,
      fileUrl:
        reportExport.status === ReportExportStatus.READY
          ? ReportExportMapper.filePath(reportExport.id)
          : null,
    };
  },

  /** `<report>-<YYYY-MM-DD>.xlsx`, with the request date in Colombia. */
  fileName(reportExport: ReportExport): string {
    const date = reportExport.createdAt.toLocaleDateString(ISO_DATE_LOCALE, {
      timeZone: PROGRAM_TIME_ZONE,
    });
    return `${reportExport.filters.reportType.toLowerCase()}-${date}.xlsx`;
  },
};
