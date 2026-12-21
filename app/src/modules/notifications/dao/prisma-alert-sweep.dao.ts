import { Injectable } from '@nestjs/common';
import {
  AlertType,
  BeneficiaryStatus,
  CutoffGradeStatus,
  FollowUpStatus,
  IesStatus,
} from '../../../common/enums/index.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import type { Prisma } from '../../../generated/prisma-tenant/client.js';
import { RISK_TRACKED_STATUSES } from '../../risk/rules/risk-defaults.js';
import { RESOLVED_REASON, type ReportWindow } from '../rules/sweep-rules.js';
import {
  AlertSweepDao,
  type AlertCause,
  type SweepTarget,
} from './alert-sweep.dao.js';

const tracked = () => ({ status: { in: [...RISK_TRACKED_STATUSES] } });

@Injectable()
export class PrismaAlertSweepDao extends AlertSweepDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async institutions() {
    const rows = await this.prisma.ies.findMany({
      where: { schemaName: { not: null }, status: { not: IesStatus.INACTIVE } },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return rows.map((row) => row.id);
  }

  periodException({ iesId, periodId }: SweepTarget) {
    return this.prisma.periodIesConfig.findUnique({
      where: { periodId_iesId: { periodId, iesId } },
      select: { closed: true, extendedDeadline: true },
    });
  }

  async missingCutoffs({ iesId, periodId }: SweepTarget) {
    const client = await this.tenants.forIes(iesId);
    const sheets = await client.trackingRecord.findMany({
      where: { periodId, beneficiary: tracked() },
      select: {
        beneficiaryId: true,
        versionId: true,
        cutoffGrades: {
          where: { status: CutoffGradeStatus.SUBMITTED },
          select: { componentId: true },
        },
      },
    });
    const components = await this.prisma.gradingModelComponent.findMany({
      where: {
        required: true,
        versionId: { in: [...new Set(sheets.map((s) => s.versionId))] },
      },
      select: { id: true, versionId: true },
    });
    const missing = sheets.filter((sheet) => {
      const submitted = new Set(sheet.cutoffGrades.map((g) => g.componentId));
      return components.some(
        (c) => c.versionId === sheet.versionId && !submitted.has(c.id),
      );
    });
    return [...new Set(missing.map((sheet) => sheet.beneficiaryId))];
  }

  async missingSelfReports(
    { iesId, periodId }: SweepTarget,
    windows: ReportWindow[],
  ) {
    if (!windows.length) return [];
    const client = await this.tenants.forIes(iesId);
    // Only ACTIVE students can submit (self-report-eligibility); the others
    // drop out of the causes, so their open alerts are closed.
    const students = await client.beneficiary.findMany({
      where: { status: BeneficiaryStatus.ACTIVE },
      select: {
        id: true,
        admissionDate: true,
        selfReports: { where: { periodId }, select: { windowName: true } },
      },
    });
    return students.flatMap((student) => {
      const sent = new Set(student.selfReports.map((r) => r.windowName));
      // A window that ended before the student was admitted is not owed.
      const missing = windows.filter(
        (w) => !sent.has(w.name) && student.admissionDate <= w.endDate,
      );
      return missing.length
        ? [{ beneficiaryId: student.id, windows: missing }]
        : [];
    });
  }

  async reconcile(target: SweepTarget, type: AlertType, causes: AlertCause[]) {
    const client = await this.tenants.forIes(target.iesId);
    await client.$transaction(async (tx) => {
      await closeResolved(tx, target.periodId, type, causes);
      await openMissing(tx, target.periodId, type, causes);
    });
  }
}

async function closeResolved(
  tx: Prisma.TransactionClient,
  periodId: string,
  alertType: AlertType,
  causes: AlertCause[],
) {
  await tx.alert.updateMany({
    where: {
      periodId,
      alertType,
      status: FollowUpStatus.OPEN,
      beneficiaryId: { notIn: causes.map((c) => c.beneficiaryId) },
    },
    data: {
      status: FollowUpStatus.CLOSED,
      closedAt: new Date(),
      closingReason: RESOLVED_REASON,
    },
  });
}

async function openMissing(
  tx: Prisma.TransactionClient,
  periodId: string,
  alertType: AlertType,
  causes: AlertCause[],
) {
  if (!causes.length) return;
  const existing = await tx.alert.findMany({
    where: {
      periodId,
      alertType,
      beneficiaryId: { in: causes.map((c) => c.beneficiaryId) },
    },
    select: {
      beneficiaryId: true,
      status: true,
      closedAt: true,
      closingReason: true,
    },
  });
  const covered = (cause: AlertCause) =>
    existing.some(
      (alert) =>
        alert.beneficiaryId === cause.beneficiaryId &&
        (alert.status === FollowUpStatus.OPEN ||
          (alert.closingReason !== RESOLVED_REASON &&
            alert.closedAt !== null &&
            alert.closedAt >= cause.since)),
    );
  const created = await tx.alert.createManyAndReturn({
    data: causes
      .filter((cause) => !covered(cause))
      .map(({ beneficiaryId, reason }) => ({
        beneficiaryId,
        reason,
        alertType,
        periodId,
      })),
    // Another instance may have opened it: the partial unique index decides.
    skipDuplicates: true,
    select: { id: true, reason: true },
  });
  await tx.alertHistory.createMany({
    data: created.map(({ id, reason }) => ({ alertId: id, reason })),
  });
}
