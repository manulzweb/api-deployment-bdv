import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../../src/common/decorators/index.js';
import type { PageRows } from '../../src/common/dto/page.js';
import { SelfReportBeneficiaryLookup } from '../../src/modules/self-reports/beneficiary-lookup.js';
import {
  SelfReportFormDao,
  type NewSelfReportFormVersion,
} from '../../src/modules/self-reports/dao/self-report-form.dao.js';
import { SelfReportQuestionDao } from '../../src/modules/self-reports/dao/self-report-question.dao.js';
import {
  DuplicateSelfReportError,
  SelfReportDao,
  type SelfReportFilters,
  type SelfReportWindowKey,
} from '../../src/modules/self-reports/dao/self-report.dao.js';
import { applyOptionScores } from '../../src/modules/self-reports/rules/form-configuration.js';
import type {
  NewSelfReport,
  OptionScore,
  SelfReport,
  SelfReportAnswer,
  SelfReportBeneficiary,
  SelfReportDetail,
  SelfReportForm,
  SelfReportQuestion,
  SelfReportStudentProfile,
  SelfReportSummary,
} from '../../src/modules/self-reports/self-reports.types.js';

/** Data the list joins from the beneficiary; names default to synthetic ones. */
export type FakeBeneficiaryProfile = Omit<
  SelfReportStudentProfile,
  'iesName' | 'programName'
> &
  Partial<Pick<SelfReportStudentProfile, 'iesName' | 'programName'>>;

const sameKey = (report: SelfReport, key: SelfReportWindowKey): boolean =>
  report.iesId === key.iesId &&
  report.beneficiaryId === key.beneficiaryId &&
  report.periodId === key.periodId &&
  (report.windowName === key.windowName ||
    Boolean(
      key.interval &&
      report.submittedAt >= key.interval.gte &&
      report.submittedAt <= key.interval.lte,
    ));

const pageOf = <T>(rows: T[], page: number, limit: number): PageRows<T> => ({
  data: rows.slice((page - 1) * limit, page * limit),
  total: rows.length,
});

/** TEST DOUBLE of the question bank (public.self_report_questions). */
export class FakeSelfReportQuestionDao extends SelfReportQuestionDao {
  constructor(public bank: SelfReportQuestion[] = []) {
    super();
  }

  async findPage({ page, limit }: { page: number; limit: number }) {
    return pageOf(this.bank, page, limit);
  }

  async findById(id: string): Promise<SelfReportQuestion | null> {
    return this.bank.find((question) => question.id === id) ?? null;
  }

  async findAll(): Promise<SelfReportQuestion[]> {
    return [...this.bank];
  }

  async saveScores(scores: OptionScore[]): Promise<void> {
    this.bank = applyOptionScores(this.bank, scores);
  }
}

/**
 * TEST DOUBLE of the form versions. It is not evidence of PostgreSQL: it
 * imitates the current version (the active one with the highest number).
 */
export class FakeSelfReportFormDao extends SelfReportFormDao {
  versions: SelfReportForm[] = [];
  /** Makes every read fail, as a malformed stored version would. */
  failWith: Error | null = null;
  /** Makes the next `create` fail, as a concurrent save would. */
  failNextCreateWith: Error | null = null;

  async findCurrent(): Promise<SelfReportForm | null> {
    if (this.failWith) throw this.failWith;
    const active = this.versions.filter(({ active }) => active);
    return active.sort((a, b) => b.version - a.version)[0] ?? null;
  }

  async findById(id: string): Promise<SelfReportForm | null> {
    if (this.failWith) throw this.failWith;
    return this.versions.find((version) => version.id === id) ?? null;
  }

  async findPage({
    page,
    limit,
    active,
  }: {
    page: number;
    limit: number;
    active?: boolean | undefined;
  }) {
    const rows = this.versions
      .filter((version) => active === undefined || version.active === active)
      .sort((a, b) => b.version - a.version);
    return pageOf(rows, page, limit);
  }

  async create({
    questions,
    trendBands,
  }: NewSelfReportFormVersion): Promise<SelfReportForm> {
    const failure = this.failNextCreateWith;
    this.failNextCreateWith = null;
    if (failure) throw failure;
    const last = Math.max(0, ...this.versions.map(({ version }) => version));
    this.versions = this.versions.map((version) => ({
      ...version,
      active: false,
    }));
    const created = {
      id: randomUUID(),
      version: last + 1,
      active: true,
      createdAt: new Date(),
      trendBands,
      legacy: false,
      questions,
    };
    this.versions.push(created);
    return created;
  }
}

interface StoredReport extends SelfReport {
  answers: SelfReportAnswer[];
  legacyAnswers: boolean;
}

/**
 * TEST DOUBLE of the self-report DAO. It is not evidence of PostgreSQL: it
 * imitates the unique key (beneficiary, period, window) of each IES schema.
 */
export class FakeSelfReportDao extends SelfReportDao {
  readonly reports: StoredReport[] = [];
  readonly profiles = new Map<string, FakeBeneficiaryProfile>();
  /** Makes the next `create` fail, as the database would. */
  failNextCreateWith: Error | null = null;
  /** Runs before `create` checks the key, to simulate a concurrent insert. */
  beforeCreate: (() => void) | null = null;
  /** How many times `findAnswers` was called, to prove there is no N+1. */
  answerReads = 0;

  /** Stores a report as a seed would, without the service. */
  seed(
    report: Omit<StoredReport, 'id' | 'legacyAnswers' | 'answers'> &
      Partial<Pick<StoredReport, 'id' | 'legacyAnswers' | 'answers'>>,
  ): StoredReport {
    const stored = {
      id: randomUUID(),
      legacyAnswers: false,
      answers: [],
      ...report,
    };
    this.reports.push(stored);
    return stored;
  }

  async findByWindow(key: SelfReportWindowKey): Promise<SelfReport | null> {
    const report = this.reports.find((candidate) => sameKey(candidate, key));
    return report ? toReport(report) : null;
  }

  async create(data: NewSelfReport): Promise<SelfReport> {
    this.beforeCreate?.();
    const failure = this.failNextCreateWith;
    this.failNextCreateWith = null;
    if (failure) throw failure;
    if (this.reports.some((report) => sameKey(report, data))) {
      throw new DuplicateSelfReportError();
    }
    return toReport(this.seed(data));
  }

  async findById(id: string): Promise<SelfReportDetail | null> {
    const report = this.reports.find((candidate) => candidate.id === id);
    if (!report) return null;
    return {
      ...this.toSummary(report),
      answers: [...report.answers],
      legacyAnswers: report.legacyAnswers,
    };
  }

  async findAll(
    filters: SelfReportFilters,
  ): Promise<{ data: SelfReportSummary[]; total: number }> {
    const matches = this.reports
      .map((report) => this.toSummary(report))
      .filter((summary) => matchesFilters(summary, filters))
      .sort(
        (a, b) =>
          b.submittedAt.getTime() - a.submittedAt.getTime() ||
          a.id.localeCompare(b.id),
      );
    return pageOf(matches, filters.page, filters.limit);
  }

  async findAnswers(
    reports: Pick<SelfReport, 'id' | 'iesId'>[],
  ): Promise<Map<string, SelfReportAnswer[]>> {
    this.answerReads += 1;
    const ids = new Set(reports.map(({ id }) => id));
    return new Map(
      this.reports
        .filter(({ id }) => ids.has(id))
        .map(({ id, answers }) => [id, [...answers]]),
    );
  }

  async findSubmittedBeneficiaryIdsForPeriod(
    iesId: string,
    periodId: string,
  ): Promise<Set<string>> {
    return new Set(
      this.reports
        .filter(
          (report) => report.iesId === iesId && report.periodId === periodId,
        )
        .map((report) => report.beneficiaryId),
    );
  }

  private toSummary(report: StoredReport): SelfReportSummary {
    return { ...toReport(report), ...this.profileOf(report) };
  }

  private profileOf(
    report: Pick<SelfReport, 'iesId' | 'beneficiaryId'>,
  ): SelfReportStudentProfile {
    const profile = this.profiles.get(report.beneficiaryId);
    if (!profile) throw new Error(`No profile for ${report.beneficiaryId}.`);
    return {
      iesName: `IES ${report.iesId}`,
      programName: `Program ${profile.programId}`,
      ...profile,
    };
  }
}

function toReport({
  answers: _answers,
  legacyAnswers: _legacy,
  ...report
}: StoredReport): SelfReport {
  return report;
}

function matchesFilters(
  summary: SelfReportSummary,
  filters: SelfReportFilters,
): boolean {
  const checks = [
    !filters.iesId || summary.iesId === filters.iesId,
    !filters.beneficiaryId || summary.beneficiaryId === filters.beneficiaryId,
    !filters.documentNumber ||
      summary.documentNumber === filters.documentNumber,
    !filters.programId || summary.programId === filters.programId,
    !filters.dateFrom || summary.submittedAt >= filters.dateFrom,
    !filters.dateTo || summary.submittedAt <= filters.dateTo,
  ];
  return checks.every(Boolean);
}

export class FakeSelfReportBeneficiaryLookup extends SelfReportBeneficiaryLookup {
  readonly beneficiaries: SelfReportBeneficiary[] = [];

  /** Like HU-06, it finds the record by id wherever its IES is. */
  async find(
    _user: AuthUser,
    beneficiaryId: string,
  ): Promise<SelfReportBeneficiary | null> {
    return (
      this.beneficiaries.find(
        (beneficiary) => beneficiary.id === beneficiaryId,
      ) ?? null
    );
  }
}
