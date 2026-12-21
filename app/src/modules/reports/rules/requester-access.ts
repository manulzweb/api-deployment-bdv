import { Role, UserStatus } from '../../../common/enums/index.js';
import type { ReportExportLease, ReportRequester } from '../reports.types.js';

/**
 * Whether the requester may still receive the export: the account is active,
 * the role has not changed and an operator still belongs to the IES of the
 * filters. Access can change between the request and the generation.
 */
export function canStillReceiveExport(
  requester: ReportRequester | null,
  lease: ReportExportLease,
): requester is ReportRequester {
  if (!requester) return false;
  if (requester.status !== UserStatus.ACTIVE) return false;
  if (requester.role !== lease.ownerRole) return false;
  if (requester.role !== Role.IES_OPERATOR) return true;
  return requester.iesId !== null && requester.iesId === lease.filters.iesId;
}
