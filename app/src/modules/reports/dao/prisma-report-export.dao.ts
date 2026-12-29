import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Role, UserStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  REPORT_FILE_TTL_HOURS,
  REPORT_LEASE_MINUTES,
  REPORT_MAX_ATTEMPTS,
} from '../../../config/report-exports.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { ReportExportQueryDto } from '../dto/report-export-query.dto.js';
import type {
  ReportExport,
  ReportExportLease,
  ReportExportForDownload,
  ReportFilters,
  ReportOwner,
  ReportRequester,
} from '../reports.types.js';
import { ReportExportDao } from './report-export.dao.js';

const FIELDS = Prisma.sql`id,status,filters,row_count AS "rowCount",created_at AS "createdAt",finished_at AS "finishedAt"`;
const FILE_TTL = Prisma.sql`make_interval(hours => ${REPORT_FILE_TTL_HOURS}::int)`;
const LEASE = Prisma.sql`make_interval(mins => ${REPORT_LEASE_MINUTES}::int)`;
const LEASE_FIELDS = Prisma.sql`${FIELDS},owner_id AS "ownerId",owner_role AS "ownerRole",lease_id AS "leaseId",attempts`;
/** A running export whose worker stopped renewing it: it crashed. */
const LEASE_EXPIRED = Prisma.sql`status='RUNNING' AND started_at<now()-${LEASE}`;
const CLAIMABLE = Prisma.sql`(status='PENDING' OR (${LEASE_EXPIRED} AND attempts<${REPORT_MAX_ATTEMPTS}))`;

/** Only the same user, with the same role and IES, sees an export. */
function ownedBy(owner: ReportOwner) {
  return Prisma.sql`owner_id=${owner.id} AND owner_role=${owner.role} AND (${owner.iesId}::text IS NULL OR filters->>'iesId'=${owner.iesId})`;
}

@Injectable()
export class PrismaReportExportDao extends ReportExportDao {
  constructor(private readonly db: PrismaService) {
    super();
  }

  async create(
    owner: ReportOwner,
    filters: ReportFilters,
  ): Promise<ReportExport | null> {
    // The unique index on the active exports of an owner turns a second
    // request into no row.
    const [created] = await this.db.$queryRaw<ReportExport[]>`
      INSERT INTO public.report_exports(id,owner_id,owner_role,filters)
      VALUES(${randomUUID()},${owner.id},${owner.role},${JSON.stringify(filters)}::jsonb)
      ON CONFLICT DO NOTHING RETURNING ${FIELDS}`;
    return created ?? null;
  }

  async list(owner: ReportOwner, query: ReportExportQueryDto) {
    const where = Prisma.sql`WHERE ${ownedBy(owner)} AND (${query.status ?? null}::text IS NULL OR status=${query.status ?? null})`;
    const [data, totals] = await this.db.$transaction([
      this.db.$queryRaw<ReportExport[]>`
        SELECT ${FIELDS} FROM public.report_exports ${where}
        ORDER BY created_at DESC,id LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`,
      this.db.$queryRaw<{ total: number }[]>`
        SELECT COUNT(*)::int AS total FROM public.report_exports ${where}`,
    ]);
    return { data, total: totals[0]?.total ?? 0 };
  }

  async findOwned(
    id: string,
    owner: ReportOwner,
  ): Promise<ReportExport | null> {
    const [found] = await this.db.$queryRaw<ReportExport[]>`
      SELECT ${FIELDS} FROM public.report_exports WHERE id=${id} AND ${ownedBy(owner)}`;
    return found ?? null;
  }

  async findOwnedForDownload(
    id: string,
    owner: ReportOwner,
  ): Promise<ReportExportForDownload | null> {
    const [found] = await this.db.$queryRaw<
      (ReportExport & { downloadable: boolean })[]
    >`
      SELECT ${FIELDS},(status='READY' AND finished_at>now()-${FILE_TTL}) AS downloadable
      FROM public.report_exports WHERE id=${id} AND ${ownedBy(owner)}`;
    if (!found) return null;
    const { downloadable, ...reportExport } = found;
    return { export: reportExport, downloadable };
  }

  async expireOldFiles(): Promise<string[]> {
    const expired = await this.db.$queryRaw<{ id: string }[]>`
      UPDATE public.report_exports SET status='EXPIRED'
      WHERE status='READY' AND finished_at<=now()-${FILE_TTL}
      RETURNING id`;
    return expired.map(({ id }) => id);
  }

  async markDelivered(id: string): Promise<void> {
    await this.db.$executeRaw`
      UPDATE public.report_exports SET status='DELIVERED'
      WHERE id=${id} AND status='READY'`;
  }

  async findReadyIds(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const ready = await this.db.$queryRaw<{ id: string }[]>`
      SELECT id FROM public.report_exports
      WHERE status='READY' AND id=ANY(${ids}::text[])`;
    return new Set(ready.map(({ id }) => id));
  }

  async claim(id: string): Promise<ReportExportLease | null> {
    const [lease] = await this.db.$queryRaw<ReportExportLease[]>`
      UPDATE public.report_exports
      SET status='RUNNING',started_at=now(),lease_id=${randomUUID()},attempts=attempts+1
      WHERE id=${id} AND ${CLAIMABLE}
      RETURNING ${LEASE_FIELDS}`;
    return lease ?? null;
  }

  async findClaimableIds(): Promise<string[]> {
    const rows = await this.db.$queryRaw<{ id: string }[]>`
      SELECT id FROM public.report_exports WHERE ${CLAIMABLE}
      ORDER BY created_at`;
    return rows.map(({ id }) => id);
  }

  failAbandoned(): Promise<ReportExportLease[]> {
    return this.db.$queryRaw<ReportExportLease[]>`
      UPDATE public.report_exports SET status='FAILED',finished_at=now()
      WHERE ${LEASE_EXPIRED} AND attempts>=${REPORT_MAX_ATTEMPTS}
      RETURNING ${LEASE_FIELDS}`;
  }

  async release(
    lease: ReportExportLease,
    { refundAttempt } = { refundAttempt: false },
  ): Promise<void> {
    await this.db.$executeRaw`
      UPDATE public.report_exports
      SET status='PENDING',started_at=NULL,lease_id=NULL,
        attempts=attempts - ${refundAttempt ? 1 : 0}::int
      WHERE id=${lease.id} AND lease_id=${lease.leaseId} AND status='RUNNING'`;
  }

  async markFailed(lease: ReportExportLease): Promise<void> {
    await this.db.$executeRaw`
      UPDATE public.report_exports SET status='FAILED',finished_at=now()
      WHERE id=${lease.id} AND lease_id=${lease.leaseId} AND status='RUNNING'`;
  }

  async findRequester(
    userId: string,
    tx?: Transaction,
  ): Promise<ReportRequester | null> {
    const user = await transactionClient(this.db, tx).user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        role: true,
        status: true,
        iesId: true,
      },
    });
    if (!user) return null;
    // The database keeps role and status as text; the CHECK constraints keep
    // them inside the enums.
    return {
      ...user,
      role: user.role as Role,
      status: user.status as UserStatus,
    };
  }

  async markReady(
    lease: ReportExportLease,
    rowCount: number,
    tx: Transaction,
  ): Promise<boolean> {
    const changed = await transactionClient(this.db, tx).$executeRaw`
      UPDATE public.report_exports
      SET status='READY',finished_at=now(),row_count=${rowCount}
      WHERE id=${lease.id} AND lease_id=${lease.leaseId} AND status='RUNNING'`;
    return changed === 1;
  }
}
