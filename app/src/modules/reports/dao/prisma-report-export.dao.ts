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
  ReportExportWithFile,
  ReportFile,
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

  async findOwnedWithFile(
    id: string,
    owner: ReportOwner,
  ): Promise<ReportExportWithFile | null> {
    const [found] = await this.db.$queryRaw<
      (ReportExport & { bytes: Uint8Array | null })[]
    >`
      SELECT ${FIELDS},CASE WHEN finished_at>now()-${FILE_TTL} THEN file_data END AS bytes
      FROM public.report_exports WHERE id=${id} AND ${ownedBy(owner)}`;
    if (!found) return null;
    const { bytes, ...reportExport } = found;
    return { export: reportExport, bytes };
  }

  async expireOldFiles(): Promise<void> {
    await this.db.$executeRaw`
      UPDATE public.report_exports SET status='EXPIRED',file_data=NULL
      WHERE status='READY' AND finished_at<=now()-${FILE_TTL}`;
  }

  async claimNext(): Promise<ReportExportLease | null> {
    const [lease] = await this.db.$queryRaw<ReportExportLease[]>`
      UPDATE public.report_exports
      SET status='RUNNING',started_at=now(),lease_id=${randomUUID()},attempts=attempts+1
      WHERE id=(SELECT id FROM public.report_exports
        WHERE (status='PENDING' AND available_at<=now())
          OR (${LEASE_EXPIRED} AND attempts<${REPORT_MAX_ATTEMPTS})
        ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
      RETURNING ${LEASE_FIELDS}`;
    return lease ?? null;
  }

  failAbandoned(): Promise<ReportExportLease[]> {
    return this.db.$queryRaw<ReportExportLease[]>`
      UPDATE public.report_exports SET status='FAILED',finished_at=now()
      WHERE ${LEASE_EXPIRED} AND attempts>=${REPORT_MAX_ATTEMPTS}
      RETURNING ${LEASE_FIELDS}`;
  }

  async retryLater(lease: ReportExportLease, delayMs: number): Promise<void> {
    await this.db.$executeRaw`
      UPDATE public.report_exports
      SET status='PENDING',started_at=NULL,lease_id=NULL,
        available_at=now()+make_interval(secs => ${delayMs / 1_000}::float8)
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
    file: ReportFile,
    tx: Transaction,
  ): Promise<boolean> {
    const changed = await transactionClient(this.db, tx).$executeRaw`
      UPDATE public.report_exports
      SET status='READY',finished_at=now(),row_count=${file.rowCount},file_data=${file.bytes}
      WHERE id=${lease.id} AND lease_id=${lease.leaseId} AND status='RUNNING'`;
    return changed === 1;
  }
}
