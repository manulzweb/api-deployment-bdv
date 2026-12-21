import { describe, expect, it } from 'vitest';
import {
  ReportExportStatus,
  ReportType,
  Role,
  UserStatus,
} from '../../../common/enums/index.js';
import { requesterOf } from '../../../../test/support/report-export-fakes.js';
import type { ReportExportLease } from '../reports.types.js';
import { canStillReceiveExport } from './requester-access.js';

function leaseOf(ownerRole: Role, iesId?: string): ReportExportLease {
  return {
    id: 'export-1',
    status: ReportExportStatus.RUNNING,
    filters: { reportType: ReportType.COMPLIANCE, iesId },
    rowCount: null,
    createdAt: new Date(),
    finishedAt: null,
    ownerId: 'user-1',
    ownerRole,
    attempts: 1,
    leaseId: 'lease-1',
  };
}

describe('canStillReceiveExport', () => {
  it('accepts an active global user with the same role', () => {
    expect(
      canStillReceiveExport(requesterOf(Role.ADMIN), leaseOf(Role.ADMIN)),
    ).toBe(true);
  });

  it('accepts an operator who still belongs to the IES of the filters', () => {
    expect(
      canStillReceiveExport(
        requesterOf(Role.IES_OPERATOR, 'ies-a'),
        leaseOf(Role.IES_OPERATOR, 'ies-a'),
      ),
    ).toBe(true);
  });

  it('refuses a user that no longer exists', () => {
    expect(canStillReceiveExport(null, leaseOf(Role.ADMIN))).toBe(false);
  });

  it('refuses an inactive account', () => {
    const requester = {
      ...requesterOf(Role.ADMIN),
      status: UserStatus.INACTIVE,
    };
    expect(canStillReceiveExport(requester, leaseOf(Role.ADMIN))).toBe(false);
  });

  it('refuses a user whose role changed', () => {
    expect(
      canStillReceiveExport(requesterOf(Role.SUPERVISOR), leaseOf(Role.ADMIN)),
    ).toBe(false);
  });

  it('refuses an operator moved to another IES', () => {
    expect(
      canStillReceiveExport(
        requesterOf(Role.IES_OPERATOR, 'ies-b'),
        leaseOf(Role.IES_OPERATOR, 'ies-a'),
      ),
    ).toBe(false);
  });
});
