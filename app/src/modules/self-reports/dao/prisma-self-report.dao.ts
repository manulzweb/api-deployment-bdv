import { Injectable } from '@nestjs/common';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { holdPeriod } from '../../../database/hold-period.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type {
  Prisma as TenantPrisma,
  SelfReport as SelfReportTenantRow,
} from '../../../generated/prisma-tenant/client.js';
import type {
  NewSelfReport,
  SelfReport,
  SelfReportAnswer,
  SelfReportDetail,
  SelfReportSummary,
} from '../self-reports.types.js';
import {
  selfReportDetailRowSchema,
  selfReportSummaryRowSchema,
  type SelfReportSummaryRow,
} from './self-report-row.schema.js';
import {
  DuplicateSelfReportError,
  SelfReportDao,
  type SelfReportFilters,
  type SelfReportWindowKey,
} from './self-report.dao.js';

type TenantClient = TenantPrisma.TransactionClient;

/** Consolidated views the global queries read; built for every IES schema. */
const CONSOLIDATED_VIEWS = ['public.v_self_reports', 'public.v_beneficiaries'];

/** PostgreSQL unique_violation, when the driver error reaches us unwrapped. */
const PG_UNIQUE_VIOLATION = '23505';

/**
 * How a violation of the unique key of self_reports (beneficiary, period,
 * window) shows up: its index name, or the name of its last field.
 */
const WINDOW_KEY_MARKERS = [
  'beneficiary_id_period_id_window_name',
  'windowName',
  'window_name',
];

/**
 * Self-reports stored in the schema of each IES, with one row per answer in
 * `self_report_answers`. Writes and the lookup of one window use the tenant
 * client of the IES taken from the student's session; queries across IES
 * read the consolidated views of public, which add the `ies_id` of each row.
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
    // Serialize submissions even when two requests saw different window names.
    // A separate statement lets the waiting transaction see the committed row.
    if (tx && key.interval) {
      const identity = JSON.stringify([
        'self-report',
        key.iesId,
        key.periodId,
        key.beneficiaryId,
      ]);
      await client.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${identity},0))`;
    }
    const row = await client.selfReport.findFirst({
      where: {
        beneficiaryId: key.beneficiaryId,
        periodId: key.periodId,
        OR: [
          { windowName: key.windowName },
          ...(key.interval ? [{ submittedAt: key.interval }] : []),
        ],
      },
    });
    return row ? fromTenantRow(key.iesId, row) : null;
  }

  async create(data: NewSelfReport, tx?: Transaction): Promise<SelfReport> {
    const client = await this.tenantClient(data.iesId, tx);
    // The risk that follows needs the period: taken before the report queues it,
    // a closure in progress cannot wait for this report while it is waited for.
    if (tx) await holdPeriod(data, tx);
    try {
      const row = await client.selfReport.create({
        data: {
          beneficiaryId: data.beneficiaryId,
          periodId: data.periodId,
          windowName: data.windowName,
          formId: data.formId,
          trend: data.trend,
          submittedAt: data.submittedAt,
          answerItems: {
            createMany: {
              data: data.answers.map(
                ({ questionId, optionId, answerText }) => ({
                  questionId,
                  optionId,
                  answerText,
                }),
              ),
            },
          },
        },
      });
      return fromTenantRow(data.iesId, row);
    } catch (error) {
      if (isWindowKeyViolation(error)) throw new DuplicateSelfReportError();
      throw error;
    }
  }

  async findById(id: string): Promise<SelfReportDetail | null> {
    if (!(await this.viewsExist())) return null;

    const rows = await this.prisma.$queryRaw<unknown[]>(Prisma.sql`
      SELECT ${SUMMARY_COLUMNS}, sr.answers IS NOT NULL AS has_legacy_answers
      ${FROM_REPORTS_WITH_PROFILE}
      WHERE sr.id = ${id}`);
    const parsed = selfReportDetailRowSchema.array().parse(rows);
    // Ids are UUIDs, so two schemas never share one; if they did, which row
    // the caller meant is unknown, and neither is returned.
    const [row, ...others] = parsed;
    if (!row || others.length > 0) return null;

    const answers = await this.findAnswers([{ id: row.id, iesId: row.ies_id }]);
    return {
      ...fromSummaryRow(row),
      answers: answers.get(row.id) ?? [],
      legacyAnswers: row.has_legacy_answers,
    };
  }

  async findAll(
    filters: SelfReportFilters,
  ): Promise<{ data: SelfReportSummary[]; total: number }> {
    if (!(await this.viewsExist())) return { data: [], total: 0 };

    const where = toWhere(filters);
    const offset = (filters.page - 1) * filters.limit;
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<unknown[]>(Prisma.sql`
        SELECT ${SUMMARY_COLUMNS}
        ${FROM_REPORTS_WITH_PROFILE}
        ${where}
        ORDER BY sr.submitted_at DESC, sr.id
        LIMIT ${filters.limit} OFFSET ${offset}`),
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count
        ${FROM_REPORTS_WITH_PROFILE}
        ${where}`),
    ]);

    return {
      data: selfReportSummaryRowSchema.array().parse(rows).map(fromSummaryRow),
      total: Number(totals[0]?.count ?? 0),
    };
  }

  async findAnswers(
    reports: Pick<SelfReport, 'id' | 'iesId'>[],
  ): Promise<Map<string, SelfReportAnswer[]>> {
    const answers = new Map<string, SelfReportAnswer[]>();
    for (const [iesId, ids] of idsByIes(reports)) {
      const client = await this.tenants.forIes(iesId);
      const rows = await client.selfReportAnswer.findMany({
        where: { selfReportId: { in: ids } },
        orderBy: [{ selfReportId: 'asc' }, { createdAt: 'asc' }],
      });
      for (const row of rows) {
        const list = answers.get(row.selfReportId) ?? [];
        list.push({
          questionId: row.questionId,
          optionId: row.optionId,
          answerText: row.answerText,
        });
        answers.set(row.selfReportId, list);
      }
    }
    return answers;
  }

  async findSubmittedBeneficiaryIdsForPeriod(
    iesId: string,
    periodId: string,
  ): Promise<Set<string>> {
    const client = await this.tenants.forIes(iesId);
    const rows = await client.selfReport.findMany({
      where: { periodId },
      select: { beneficiaryId: true },
      distinct: ['beneficiaryId'],
    });
    return new Set(rows.map((row) => row.beneficiaryId));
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

/**
 * The beneficiary of a report lives in the same IES schema as the report.
 * The IES and program names come in the same query, so a page or an export
 * makes no query per row; they are the CURRENT ones of the beneficiary.
 */
const FROM_REPORTS_WITH_PROFILE = Prisma.sql`
  FROM public.v_self_reports sr
  JOIN public.v_beneficiaries b
    ON b.id = sr.beneficiary_id AND b.ies_id = sr.ies_id
  LEFT JOIN public.ies i ON i.id = sr.ies_id
  LEFT JOIN public.programs p ON p.id = b.program_id`;

const SUMMARY_COLUMNS = Prisma.sql`
  sr.id, sr.ies_id, sr.beneficiary_id, sr.period_id, sr.window_name,
  sr.form_id, sr.trend, sr.submitted_at, b.document_number, b.full_name,
  b.program_id, i.name AS ies_name, p.name AS program_name`;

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

/**
 * Only the unique key of the window is a duplicate submission; a repeated
 * answer, a foreign key or a check failing is a defect and is not hidden.
 */
function isWindowKeyViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2002' && mentionsWindowKey(error.meta);
  }
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  return error.code === PG_UNIQUE_VIOLATION && mentionsWindowKey(error);
}

/** The driver names the index; Prisma may name the fields instead. */
function mentionsWindowKey(details: unknown): boolean {
  const text = JSON.stringify(details ?? {});
  return WINDOW_KEY_MARKERS.some((marker) => text.includes(marker));
}

/** Report ids grouped by the IES schema that holds them. */
function idsByIes(
  reports: Pick<SelfReport, 'id' | 'iesId'>[],
): Map<string, string[]> {
  const byIes = new Map<string, string[]>();
  for (const { id, iesId } of reports) {
    byIes.set(iesId, [...(byIes.get(iesId) ?? []), id]);
  }
  return byIes;
}

function fromTenantRow(iesId: string, row: SelfReportTenantRow): SelfReport {
  return {
    id: row.id,
    iesId,
    beneficiaryId: row.beneficiaryId,
    periodId: row.periodId,
    windowName: row.windowName,
    formId: row.formId,
    trend: row.trend,
    submittedAt: row.submittedAt,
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
    iesName: row.ies_name,
    programName: row.program_name,
  };
}
