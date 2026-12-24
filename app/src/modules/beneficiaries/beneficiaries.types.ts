import type { BaseEntity } from '../../common/entities/base.entity.js';
import type {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
} from '../../common/enums/index.js';
import type { BeneficiarySex } from '../../generated/prisma-tenant/client.js';
import type { ImportRejectionDto } from './dto/beneficiary-import-response.dto.js';

/**
 * Calendar day without time or time zone, as `YYYY-MM-DD`. It mirrors a
 * PostgreSQL `DATE` column, so it is kept as text end to end: converting it
 * to a `Date` could move it to the previous day in Colombia (UTC-5).
 */
type CalendarDate = string;

/**
 * Scholarship holder. The tenant table has no `ies_id` (the IES schema says
 * which IES the row belongs to), so `iesId` is resolved by the DAO from
 * trusted data (the beneficiary index), never taken from the client.
 */
export interface Beneficiary extends BaseEntity {
  iesId: string;
  fullName: string;
  documentNumber: string;
  email: string;
  phone: string;
  sex?: BeneficiarySex;
  originSchool: string;
  programId: string;
  currentSemester: number;
  admissionDate: CalendarDate;
  cohortYear: number;
  status: BeneficiaryStatus;
  /** What led to the status; `null` while ACTIVE. */
  statusCause: BeneficiaryStatusCause | null;
}

/**
 * One row of the status history, written together with the new status. The
 * previous cause is part of the compare-and-set; the row keeps the new one.
 */
export interface BeneficiaryStatusChange {
  previousStatus: BeneficiaryStatus;
  previousCause: BeneficiaryStatusCause | null;
  newStatus: BeneficiaryStatus;
  newCause: BeneficiaryStatusCause | null;
  reason: string;
  effectiveDate: CalendarDate;
  changedById: string;
}

export const BENEFICIARY_AUDIT_ENTITY = 'beneficiary';

export const BENEFICIARY_REGISTERED_EVENT = 'beneficiary.registered';
export const BENEFICIARY_STATUS_CHANGED_EVENT = 'beneficiary.status-changed';

/** Published after the registration commits; carries no personal data. */
export interface BeneficiaryRegisteredEvent {
  beneficiaryId: string;
  iesId: string;
  programId: string;
  cohortYear: number;
  userId: string;
  occurredAt: string;
}

/**
 * Published after a status change commits. Consumers read the current status
 * instead of trusting `to`, so a repeated or late event converges.
 */
export interface BeneficiaryStatusChangedEvent {
  beneficiaryId: string;
  iesId: string;
  from: BeneficiaryStatus;
  to: BeneficiaryStatus;
  effectiveDate: CalendarDate;
  userId: string;
  occurredAt: string;
}

/** An uploaded workbook, without any HTTP or Express type. */
export interface ImportFile {
  content: Uint8Array;
  /** Name given by the client: only its extension is checked. */
  fileName: string;
}

/** Outcome of a bulk import: rows actually registered and rows rejected. */
export interface BeneficiaryImport {
  totalRows: number;
  /** Rows that passed the template checks, registered or not. */
  validRows: number;
  imported: Array<{ row: number; beneficiary: Beneficiary }>;
  rejected: ImportRejectionDto[];
}

/** Outcome of reviewing a workbook before importing it; nothing is stored. */
export interface BeneficiaryImportReview {
  totalRows: number;
  /** Rows the import would reject today; every other row would be registered. */
  rejected: ImportRejectionDto[];
}
