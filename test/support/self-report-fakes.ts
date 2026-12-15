import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../../src/common/decorators/index.js';
import { SelfReportBeneficiaryLookup } from '../../src/modules/self-reports/beneficiary-lookup.js';
import { SelfReportFormDao } from '../../src/modules/self-reports/dao/self-report-form.dao.js';
import {
  DuplicateSelfReportError,
  SelfReportDao,
  UnreadableSelfReportError,
  type SelfReportFilters,
  type SelfReportWindowKey,
} from '../../src/modules/self-reports/dao/self-report.dao.js';
import type {
  NewSelfReport,
  SelfReport,
  SelfReportAnswer,
  SelfReportBeneficiary,
  SelfReportForm,
  SelfReportSummary,
  SelfReportTrend,
} from '../../src/modules/self-reports/self-reports.types.js';
import { SelfReportTrendCalculator } from '../../src/modules/self-reports/trend-calculator.js';

/** Data the list joins from the beneficiary. */
export interface FakeBeneficiaryProfile {
  documentNumber: string;
  fullName: string;
  programId: string;
}

const sameKey = (report: SelfReport, key: SelfReportWindowKey): boolean =>
  report.iesId === key.iesId &&
  report.beneficiaryId === key.beneficiaryId &&
  report.periodId === key.periodId &&
  report.windowName === key.windowName;

/**
 * TEST DOUBLE of the self-report DAO. It is not evidence of PostgreSQL: it
 * imitates the unique key (beneficiary, period, window) of each IES schema.
 */
export class FakeSelfReportDao extends SelfReportDao {
  readonly reports: SelfReport[] = [];
  readonly profiles = new Map<string, FakeBeneficiaryProfile>();
  /** Makes the next `create` fail, as the database would. */
  failNextCreateWith: Error | null = null;
  /** Runs before `create` checks the key, to simulate a concurrent insert. */
  beforeCreate: (() => void) | null = null;
  /** Reports whose stored answers the real DAO could not read. */
  readonly unreadableIds = new Set<string>();

  async findByWindow(key: SelfReportWindowKey): Promise<SelfReport | null> {
    return this.readable(
      this.reports.find((report) => sameKey(report, key)) ?? null,
    );
  }

  async create(data: NewSelfReport): Promise<SelfReport> {
    this.beforeCreate?.();
    const failure = this.failNextCreateWith;
    this.failNextCreateWith = null;
    if (failure) throw failure;
    if (this.reports.some((report) => sameKey(report, data))) {
      throw new DuplicateSelfReportError();
    }
    const report = { ...data, id: randomUUID() };
    this.reports.push(report);
    return report;
  }

  async findById(id: string): Promise<SelfReport | null> {
    return this.readable(
      this.reports.find((report) => report.id === id) ?? null,
    );
  }

  private readable(report: SelfReport | null): SelfReport | null {
    if (report && this.unreadableIds.has(report.id)) {
      throw new UnreadableSelfReportError(report.id);
    }
    return report;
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
    const start = (filters.page - 1) * filters.limit;
    return {
      data: matches.slice(start, start + filters.limit),
      total: matches.length,
    };
  }

  private toSummary({
    answers: _answers,
    ...report
  }: SelfReport): SelfReportSummary {
    const profile = this.profiles.get(report.beneficiaryId);
    if (!profile) throw new Error(`No profile for ${report.beneficiaryId}.`);
    return { ...report, ...profile };
  }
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

export class FakeSelfReportFormDao extends SelfReportFormDao {
  forms: SelfReportForm[] = [];
  /** Makes `findActive` fail, as a malformed stored version would. */
  failWith: Error | null = null;

  async findActive(): Promise<SelfReportForm[]> {
    if (this.failWith) throw this.failWith;
    return this.forms
      .filter((form) => form.active)
      .sort((a, b) => a.version - b.version);
  }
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

/** TEST DOUBLE: returns a fixed trend; it is not the official formula. */
export class FakeSelfReportTrendCalculator extends SelfReportTrendCalculator {
  trend: SelfReportTrend = 'POSITIVE';
  readonly calls: SelfReportAnswer[][] = [];

  calculate(
    _form: SelfReportForm,
    answers: SelfReportAnswer[],
  ): SelfReportTrend {
    this.calls.push(answers);
    return this.trend;
  }
}
