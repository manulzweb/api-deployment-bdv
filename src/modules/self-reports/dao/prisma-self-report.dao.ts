import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type {
  Prisma as TenantPrisma,
  SelfReport as SelfReportTenantRow,
} from '../../../generated/prisma-tenant/client.js';
import { selfReportAnswerSchema } from '../schemas/submit-self-report.schema.js';
import type {
  NewSelfReport,
  SelfReport,
  SelfReportAnswer,
  SelfReportSummary,
} from '../self-reports.types.js';
import {
  selfReportRowSchema,
  selfReportSummaryRowSchema,
  type SelfReportRow,
  type SelfReportSummaryRow,
} from './self-report-row.schema.js';
import {
  DuplicateSelfReportError,
  SelfReportDao,
  UnreadableSelfReportError,
  type SelfReportFilters,
  type SelfReportWindowKey,
} from './self-report.dao.js';

type TenantClient = TenantPrisma.TransactionClient;

const storedAnswersSchema = z.array(selfReportAnswerSchema);

/** Consolidated views the global queries read; built for every IES schema. */
const CONSOLIDATED_VIEWS = ['public.v_self_reports', 'public.v_beneficiaries'];

/** PostgreSQL unique_violation, when the driver error reaches us unwrapped. */
const PG_UNIQUE_VIOLATION = '23505';

/**
 * Self-reports stored in the schema of each IES. Writes and the lookup of
 * one window use the tenant client of the IES taken from the student's
 * session; queries across IES read the consolidated views of public, which
 * add the `ies_id` of each row.
 */
@Injectable()
export class PrismaSelfReportDao extends SelfReportDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async findByWindow(
    key: SelfReportWindowKey,
    tx?: Transaction,
  ): Promise<SelfReport | null> {
    const client = await this.tenantClient(key.iesId, tx);
    const row = await client.selfReport.findUnique({
      where: {
        beneficiaryId_periodId_windowName: {
          beneficiaryId: key.beneficiaryId,
          periodId: key.periodId,
          windowName: key.windowName,
        },
      },
    });
    return row ? fromTenantRow(key.iesId, row) : null;
  }

  async create(data: NewSelfReport, tx?: Transaction): Promise<SelfReport> {
    const client = await this.tenantClient(data.iesId, tx);
    try {
      const row = await client.selfReport.create({
        data: {
          beneficiaryId: data.beneficiaryId,
          periodId: data.periodId,
          windowName: data.windowName,
          formId: data.formId,
          answers: toStoredAnswers(data.answers),
          trend: data.trend,
          submittedAt: data.submittedAt,
        },
      });
      return fromTenantRow(data.iesId, row);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateSelfReportError();
      throw error;
    }
  }

  async findById(id: string): Promise<SelfReport | null> {
    if (!(await this.viewsExist())) return null;

    const rows = await this.prisma.$queryRaw<unknown[]>(Prisma.sql`
      SELECT id, ies_id, beneficiary_id, period_id, window_name, form_id,
             answers, trend, submitted_at
      FROM public.v_self_reports
      WHERE id = ${id}`);
    const parsed = selfReportRowSchema.array().parse(rows);
    // Ids are UUIDs, so two schemas never share one; if they did, which row
    // the caller meant is unknown, and neither is returned.
    const [row, ...others] = parsed;
    if (!row || others.length > 0) return null;
    return fromViewRow(row);
  }

  async findAll(
    filters: SelfReportFilters,
  ): Promise<{ data: SelfReportSummary[]; total: number }> {
    if (!(await this.viewsExist())) return { data: [], total: 0 };

    const where = toWhere(filters);
    const offset = (filters.page - 1) * filters.limit;
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<unknown[]>(Prisma.sql`
        SELECT sr.id, sr.ies_id, sr.beneficiary_id, sr.period_id,
               sr.window_name, sr.form_id, sr.trend, sr.submitted_at,
               b.document_number, b.full_name, b.program_id
        ${FROM_REPORTS_WITH_BENEFICIARY}
        ${where}
        ORDER BY sr.submitted_at DESC, sr.id
        LIMIT ${filters.limit} OFFSET ${offset}`),
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count
        ${FROM_REPORTS_WITH_BENEFICIARY}
        ${where}`),
    ]);

    return {
      data: selfReportSummaryRowSchema.array().parse(rows).map(fromSummaryRow),
      total: Number(totals[0]?.count ?? 0),
    };
  }

  /** The handle of the caller's tenant transaction, or the IES client. */
  private async tenantClient(
    iesId: string,
    tx?: Transaction,
  ): Promise<TenantClient> {
    if (tx) return tx as TenantClient;
    return this.tenants.forIes(iesId);
  }

  /**
   * The views exist once an IES schema has been migrated; before that there
   * is nothing to read.
   */
  private async viewsExist(): Promise<boolean> {
    const [result] = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT bool_and(to_regclass(name) IS NOT NULL) AS found
      FROM unnest(${CONSOLIDATED_VIEWS}::text[]) AS name`;
    return result?.found === true;
  }
}

/** The beneficiary of a report lives in the same IES schema as the report. */
const FROM_REPORTS_WITH_BENEFICIARY = Prisma.sql`
  FROM public.v_self_reports sr
  JOIN public.v_beneficiaries b
    ON b.id = sr.beneficiary_id AND b.ies_id = sr.ies_id`;

/** Builds the parameterized filter of the list; every value is a bound parameter. */
function toWhere(filters: SelfReportFilters): Prisma.Sql {
  const conditions = [
    filters.iesId !== undefined && Prisma.sql`sr.ies_id = ${filters.iesId}`,
    filters.beneficiaryId !== undefined &&
      Prisma.sql`sr.beneficiary_id = ${filters.beneficiaryId}`,
    filters.documentNumber !== undefined &&
      Prisma.sql`b.document_number = ${filters.documentNumber}`,
    filters.programId !== undefined &&
      Prisma.sql`b.program_id = ${filters.programId}`,
    filters.dateFrom !== undefined &&
      Prisma.sql`sr.submitted_at >= ${filters.dateFrom}`,
    filters.dateTo !== undefined &&
      Prisma.sql`sr.submitted_at <= ${filters.dateTo}`,
  ].filter((condition) => condition !== false);

  return conditions.length
    ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : Prisma.empty;
}

/** Plain objects: the JSON column takes no class instances or extra fields. */
function toStoredAnswers(
  answers: SelfReportAnswer[],
): TenantPrisma.InputJsonArray {
  return answers.map(({ questionId, value }) => ({ questionId, value }));
}

function readAnswers(id: string, stored: unknown): SelfReportAnswer[] {
  const answers = storedAnswersSchema.safeParse(stored);
  if (!answers.success) throw new UnreadableSelfReportError(id);
  return answers.data;
}

function isUniqueViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2002';
  }
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  return error.code === PG_UNIQUE_VIOLATION;
}

function fromTenantRow(iesId: string, row: SelfReportTenantRow): SelfReport {
  return {
    id: row.id,
    iesId,
    beneficiaryId: row.beneficiaryId,
    periodId: row.periodId,
    windowName: row.windowName,
    formId: row.formId,
    answers: readAnswers(row.id, row.answers),
    trend: row.trend,
    submittedAt: row.submittedAt,
  };
}

function fromViewRow(row: SelfReportRow): SelfReport {
  return {
    id: row.id,
    iesId: row.ies_id,
    beneficiaryId: row.beneficiary_id,
    periodId: row.period_id,
    windowName: row.window_name,
    formId: row.form_id,
    answers: readAnswers(row.id, row.answers),
    trend: row.trend,
    submittedAt: row.submitted_at,
  };
}

function fromSummaryRow(row: SelfReportSummaryRow): SelfReportSummary {
  return {
    id: row.id,
    iesId: row.ies_id,
    beneficiaryId: row.beneficiary_id,
    periodId: row.period_id,
    windowName: row.window_name,
    formId: row.form_id,
    trend: row.trend,
    submittedAt: row.submitted_at,
    documentNumber: row.document_number,
    fullName: row.full_name,
    programId: row.program_id,
  };
}
