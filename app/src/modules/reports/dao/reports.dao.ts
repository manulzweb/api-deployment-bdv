import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../../../common/decorators/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type {
  Job,
  Lease,
  RequestFilters,
  ExportQuery,
} from '../reports.schema.js';
import { workbook } from '../mapper/workbook.js';
import { reportQuery } from './report-query.js';
const fields = Prisma.sql`id,status,filters,row_count AS "rowCount",created_at AS "createdAt",finished_at AS "finishedAt"`;
function ownership(user: AuthUser) {
  const ies = user.scope.type === 'IES' ? user.scope.iesId : null;
  return Prisma.sql`owner_id=${user.id} AND owner_role=${user.role} AND (${ies}::text IS NULL OR filters->>'iesId'=${ies})`;
}
@Injectable()
export class ReportsDao {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditLogger,
  ) {}
  async valid(f: RequestFilters) {
    if (
      f.periodId &&
      !(await this.db.academicPeriod.count({ where: { id: f.periodId } }))
    )
      return false;
    if (f.iesId && !(await this.db.ies.count({ where: { id: f.iesId } })))
      return false;
    if (
      f.programId &&
      !(await this.db.program.count({
        where: { id: f.programId, iesId: f.iesId },
      }))
    )
      return false;
    if (
      f.beneficiaryId &&
      !(await this.db.beneficiaryIndex.count({
        where: { beneficiaryId: f.beneficiaryId, iesId: f.iesId },
      }))
    )
      return false;
    return true;
  }
  async create(user: AuthUser, f: RequestFilters) {
    const [job] = await this.db.$queryRaw<
      Job[]
    >`INSERT INTO public.report_exports(id,owner_id,owner_role,filters)
 VALUES(${randomUUID()},${user.id},${user.role},${JSON.stringify(f)}::jsonb) ON CONFLICT DO NOTHING RETURNING ${fields}`;
    return job;
  }
  async list(user: AuthUser, q: ExportQuery) {
    const where = Prisma.sql`WHERE ${ownership(user)} AND (${q.status ?? null}::text IS NULL OR status=${q.status ?? null})`;
    const [rows, totals] = await this.db.$transaction([
      this.db.$queryRaw<
        Job[]
      >`SELECT ${fields} FROM public.report_exports ${where} ORDER BY created_at DESC,id LIMIT ${q.limit} OFFSET ${(q.page - 1) * q.limit}`,
      this.db.$queryRaw<
        { total: number }[]
      >`SELECT COUNT(*)::int AS total FROM public.report_exports ${where}`,
    ]);
    return { rows, total: totals[0].total };
  }
  async find(id: string, user: AuthUser, file: boolean) {
    const [job] = await this.db.$queryRaw<
      (Job & { bytes?: Uint8Array })[]
    >`SELECT ${fields} ${file ? Prisma.sql`,CASE WHEN finished_at>now()-interval '24 hours' THEN file_data END AS bytes` : Prisma.empty}
 FROM public.report_exports WHERE id=${id} AND ${ownership(user)}`;
    return job;
  }
  async claim() {
    await this.db
      .$executeRaw`UPDATE public.report_exports SET status='EXPIRED',file_data=NULL WHERE status='READY' AND finished_at<=now()-interval '24 hours'`;
    const [job] = await this.db.$queryRaw<
      Lease[]
    >`UPDATE public.report_exports SET status='RUNNING',started_at=now(),lease_id=${randomUUID()}
 WHERE id=(SELECT id FROM public.report_exports WHERE status='PENDING' OR (status='RUNNING' AND started_at<now()-interval '15 minutes') ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
 RETURNING ${fields},owner_id AS owner,owner_role AS role,lease_id AS lease`;
    return job;
  }
  async fail(j: Lease) {
    await this.db
      .$executeRaw`UPDATE public.report_exports SET status='FAILED',finished_at=now() WHERE id=${j.id} AND lease_id=${j.lease} AND status='RUNNING'`;
  }
  async render(j: Lease) {
    return this.db.$transaction(
      async (tx) => {
        const owner = await tx.user.findUnique({
          where: { id: j.owner },
          select: {
            role: true,
            status: true,
            name: true,
            iesId: true,
            email: true,
          },
        });
        if (
          !owner ||
          owner.status !== 'ACTIVE' ||
          owner.role !== j.role ||
          (owner.role === 'IES_OPERATOR' &&
            (!owner.iesId || owner.iesId !== j.filters.iesId))
        )
          throw new Error('Report access changed.');
        const book = workbook(j.filters, owner.name);
        await tx.$executeRaw(
          Prisma.sql`DECLARE report_rows NO SCROLL CURSOR FOR ${reportQuery(j.filters)}`,
        );
        for (;;) {
          const rows = await tx.$queryRaw<
            { cells: unknown[] }[]
          >`FETCH FORWARD 500 FROM report_rows`;
          for (const row of rows) book.add(row.cells);
          if (rows.length < 500) break;
        }
        const { count, bytes } = book.finish();
        const changed =
          await tx.$executeRaw`UPDATE public.report_exports SET status='READY',finished_at=now(),row_count=${count},file_data=${bytes} WHERE id=${j.id} AND lease_id=${j.lease} AND status='RUNNING'`;
        if (changed !== 1) throw new Error('Report lease expired.');
        await this.audit.record(
          {
            userId: j.owner,
            action: 'REPORT_EXPORT',
            entity: 'report_export',
            entityId: j.id,
            iesId: j.filters.iesId,
            newValue: { filters: j.filters, count },
          },
          tx,
        );
        return owner.email;
      },
      { timeout: 600000, isolationLevel: 'RepeatableRead' },
    );
  }
}
