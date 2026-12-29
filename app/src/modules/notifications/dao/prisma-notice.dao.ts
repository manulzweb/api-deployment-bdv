import { Injectable } from '@nestjs/common';
import {
  BeneficiaryStatus,
  FollowUpStatus,
  Role,
  UserStatus,
} from '../../../common/enums/index.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { NoticeDao, type ReminderKey } from './notice.dao.js';

@Injectable()
export class PrismaNoticeDao extends NoticeDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async pendingAlerts(iesId: string, limit: number) {
    const client = await this.tenants.forIes(iesId);
    const rows = await client.alert.findMany({
      where: { notifiedAt: null, status: FollowUpStatus.OPEN },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
      select: {
        id: true,
        alertType: true,
        beneficiary: { select: { fullName: true } },
      },
    });
    return rows.map(({ id, alertType, beneficiary }) => ({
      id,
      alertType,
      studentName: beneficiary.fullName,
    }));
  }

  async claimAlert(iesId: string, alertId: string) {
    const client = await this.tenants.forIes(iesId);
    const { count } = await client.alert.updateMany({
      where: { id: alertId, notifiedAt: null },
      data: { notifiedAt: new Date() },
    });
    return count > 0;
  }

  async releaseAlert(iesId: string, alertId: string) {
    const client = await this.tenants.forIes(iesId);
    await client.alert.updateMany({
      where: { id: alertId },
      data: { notifiedAt: null },
    });
  }

  alertRecipients(iesId: string) {
    return this.prisma.user.findMany({
      where: {
        status: UserStatus.ACTIVE,
        OR: [{ role: Role.ADMIN }, { role: Role.IES_OPERATOR, iesId }],
      },
      select: { email: true, name: true },
      orderBy: { id: 'asc' },
    });
  }

  async reminderRecipients({ iesId, periodId, windowName, kind }: ReminderKey) {
    const client = await this.tenants.forIes(iesId);
    // Only ACTIVE students can submit a self-report (self-report-eligibility).
    const pending = await client.beneficiary.findMany({
      where: {
        status: BeneficiaryStatus.ACTIVE,
        selfReports: { none: { periodId, windowName } },
        selfReportReminders: { none: { periodId, windowName, kind } },
      },
      select: { id: true },
    });
    const users = await this.prisma.user.findMany({
      where: {
        role: Role.STUDENT,
        status: UserStatus.ACTIVE,
        studentId: { in: pending.map((row) => row.id) },
      },
      select: { email: true, name: true, studentId: true },
    });
    return users.flatMap(({ email, name, studentId }) =>
      studentId ? [{ email, name, beneficiaryId: studentId }] : [],
    );
  }

  async claimReminder(
    { iesId, periodId, windowName, kind }: ReminderKey,
    beneficiaryId: string,
  ) {
    const client = await this.tenants.forIes(iesId);
    const { count } = await client.selfReportReminder.createMany({
      data: [{ beneficiaryId, periodId, windowName, kind }],
      skipDuplicates: true,
    });
    return count > 0;
  }
}
