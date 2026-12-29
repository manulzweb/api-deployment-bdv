import type {
  ReportExportStatus,
  Role,
  UserStatus,
} from '../../common/enums/index.js';
import type { ReportExportRequestDto } from './dto/report-export-request.dto.js';

/** The report and the filters the user asked for. */
export type ReportFilters = ReportExportRequestDto;

/** Entity used in the audit log for every finished export. */
export const REPORT_EXPORT_AUDIT_ENTITY = 'report_export';

/** One requested export. */
export interface ReportExport {
  id: string;
  status: ReportExportStatus;
  filters: ReportFilters;
  rowCount: number | null;
  createdAt: Date;
  finishedAt: Date | null;
}

/** An export a worker is generating, with what it needs to finish it. */
export interface ReportExportLease extends ReportExport {
  ownerId: string;
  /** Role of the owner when the export was requested. */
  ownerRole: Role;
  leaseId: string;
  /** Times a worker took the export, this one included. */
  attempts: number;
}

/**
 * Who owns an export: only the same user, with the same role and IES, can
 * read or download it.
 */
export interface ReportOwner {
  id: string;
  role: Role;
  /** IES of an operator; null for a global user. */
  iesId: string | null;
}

/** The requester, read again from the database before generating. */
export interface ReportRequester {
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  iesId: string | null;
}

/** An export and whether its file can still be downloaded. */
export interface ReportExportForDownload {
  export: ReportExport;
  /** READY and inside the download time: the file should be on disk. */
  downloadable: boolean;
}

/** Cutoff grades shown in the GRADES report, by position in the model. */
export const CUTOFF_COLUMNS = 6;

/** Whether the student sent a self-report in the period (COMPLIANCE). */
export const SELF_REPORT_SUBMITTED = 'SUBMITTED';
export const SELF_REPORT_NOT_SUBMITTED = 'NOT_SUBMITTED';

/** Names of what the filters point to, for the heading of the workbook. */
export interface ReportFilterNames {
  period: string | null;
  ies: string | null;
  program: string | null;
  /** Name and document of the student. */
  beneficiary: string | null;
  /** IES of the report whose data is temporarily unavailable. */
  missingIes: string[];
}
