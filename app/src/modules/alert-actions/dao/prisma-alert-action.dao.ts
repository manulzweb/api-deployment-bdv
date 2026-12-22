import { Injectable } from '@nestjs/common';
import {
  FollowUpStatus,
  Role,
  UserStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { Prisma as PublicPrisma } from '../../../generated/prisma/client.js';
import type { Prisma } from '../../../generated/prisma-tenant/client.js';
import type {
  AlertAction,
  AlertActionChanges,
  AlertActionDetail,
  AlertRef,
} from '../alert-actions.types.js';
import {
  AlertActionDao,
  type BoardFilter,
  type NewAlertAction,
  type PageRequest,
} from './alert-action.dao.js';

const sql = PublicPrisma.sql;

type StoredRow = Omit<AlertAction, 'status'> & { status: string };

const toAction = (row: StoredRow): AlertAction => ({
  ...row,
  status: row.status as FollowUpStatus,
});

type BoardRow = StoredRow & {
  iesId: string;
  beneficiaryId: string;
  studentName: string;
  alertType: string;
  alertStatus: string;
};

const toDetail = ({
  iesId,
  beneficiaryId,
  studentName,
  alertType,
  alertStatus,
  ...action
}: BoardRow): AlertActionDetail => ({
  ...toAction(action),
  alert: {
    id: action.alertId,
    iesId,
    beneficiaryId,
    studentName,
    alertType,
    status: alertStatus as FollowUpStatus,
  },
});

@Injectable()
export class PrismaAlertActionDao extends AlertActionDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async findAlert(alertId: string): Promise<AlertRef | null> {
    if (!(await this.hasView('public.v_alerts'))) return null;
    const [row] = await this.prisma.$queryRaw<AlertRef[]>`
      SELECT a.id, a.ies_id AS "iesId", a.beneficiary_id AS "beneficiaryId",
        b.full_name AS "studentName", a.alert_type AS "alertType",
        a.status::text AS status
      FROM public.v_alerts a
      JOIN public.v_beneficiaries b
        ON b.id = a.beneficiary_id AND b.ies_id = a.ies_id
      WHERE a.id = ${alertId}`;
    return row ?? null;
  }

  async findByAlert(alert: AlertRef, { page, limit }: PageRequest) {
    const client = await this.tenants.forIes(alert.iesId);
    const where = { alertId: alert.id };
    const [rows, total] = await client.$transaction([
      client.alertAction.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.alertAction.count({ where }),
    ]);
    return { data: rows.map(toAction), total };
  }

  async findById(alert: AlertRef, actionId: string) {
    const client = await this.tenants.forIes(alert.iesId);
    const row = await client.alertAction.findFirst({
      where: { id: actionId, alertId: alert.id },
    });
    return row ? toAction(row) : null;
  }

  async board({ iesId, status, dueBefore, page, limit }: BoardFilter) {
    if (!(await this.hasView('public.v_alert_actions'))) {
      return { data: [], total: 0 };
    }
    const source = sql`public.v_alert_actions x
      JOIN public.v_alerts a ON a.id = x.alert_id AND a.ies_id = x.ies_id
      JOIN public.v_beneficiaries b
        ON b.id = a.beneficiary_id AND b.ies_id = a.ies_id
      WHERE x.status::text = ${status}
        AND (${iesId ?? null}::text IS NULL OR x.ies_id = ${iesId ?? null})
        AND (${dueBefore ?? null}::date IS NULL OR x.due_date < ${dueBefore ?? null}::date)`;
    const [rows, [count]] = await Promise.all([
      this.prisma.$queryRaw<BoardRow[]>(sql`
        SELECT x.id, x.alert_id AS "alertId", x.description,
          x.assignee_id AS "assigneeId", x.due_date AS "dueDate",
          x.status::text AS status, x.created_by_id AS "createdById",
          x.completed_at AS "completedAt", x.created_at AS "createdAt",
          x.updated_at AS "updatedAt", x.ies_id AS "iesId",
          a.beneficiary_id AS "beneficiaryId", b.full_name AS "studentName",
          a.alert_type AS "alertType", a.status::text AS "alertStatus"
        FROM ${source}
        ORDER BY x.due_date NULLS LAST, x.created_at, x.id
        LIMIT ${limit} OFFSET ${(page - 1) * limit}`),
      this.prisma.$queryRaw<{ total: bigint }[]>(
        sql`SELECT COUNT(*) AS total FROM ${source}`,
      ),
    ]);
    return { data: rows.map(toDetail), total: Number(count?.total ?? 0) };
  }

  async canBeAssigned(userId: string, iesId: string) {
    const found = await this.prisma.user.count({
      where: {
        id: userId,
        status: UserStatus.ACTIVE,
        OR: [{ role: Role.ADMIN }, { role: Role.IES_OPERATOR, iesId }],
      },
    });
    return found > 0;
  }

  async create(data: NewAlertAction, tx: Transaction) {
    const client = tx as Prisma.TransactionClient;
    return toAction(await client.alertAction.create({ data }));
  }

  async update(actionId: string, data: AlertActionChanges, tx: Transaction) {
    const client = tx as Prisma.TransactionClient;
    return toAction(
      await client.alertAction.update({ where: { id: actionId }, data }),
    );
  }

  /** The consolidated views exist only once some IES has a schema. */
  private async hasView(view: string): Promise<boolean> {
    const [row] = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT to_regclass(${view}) IS NOT NULL AS found`;
    return Boolean(row?.found);
  }
}
