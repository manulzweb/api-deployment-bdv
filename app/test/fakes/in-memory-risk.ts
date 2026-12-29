import {
  BeneficiaryStatus,
  type RiskDimension,
} from '../../src/common/enums/index.js';
import {
  RiskDao,
  type RiskContext,
} from '../../src/modules/risk/dao/risk.dao.js';
import type {
  RiskTarget,
  StoredAssessment,
} from '../../src/modules/risk/risk.types.js';
import type { InMemoryTrackingRecordDao } from './in-memory-tracking.js';
import type { RiskHistoryQuery } from '../../src/modules/risk/dto/risk.dto.js';
import type { RiskPolicy } from '../../src/modules/risk/risk.types.js';
import { PolicyDao } from '../../src/modules/risk/dao/policy.dao.js';

class InMemoryPolicyDao extends PolicyDao {
  readonly institutions = new Set<string>();
  readonly settings = new Map<string | null, RiskPolicy>();
  async iesExists(id: string) {
    return this.institutions.has(id);
  }
  async find(id: string | null) {
    return this.settings.get(id) ?? null;
  }
  async store(id: string | null, policy: RiskPolicy) {
    this.settings.set(id, policy);
  }
  async enqueue() {
    return 0;
  }
}

/** Tracking HTTP fixture with one 0-5 model per tenant. */
export class InMemoryRiskDao extends RiskDao {
  readonly history: StoredAssessment[] = [];
  readonly alerts: StoredAssessment[] = [];
  readonly periods = new Set<string>();
  readonly policies = new InMemoryPolicyDao();
  constructor(private readonly tracking: InMemoryTrackingRecordDao) {
    super();
  }
  async institutionOf(id: string) {
    return (await this.tracking.findBeneficiaryTarget(id))?.iesId ?? null;
  }
  async periodExists(periodId: string) {
    return this.periods.has(periodId);
  }
  async current({ beneficiaryId, periodId }: RiskTarget) {
    return this.history
      .filter(
        (row) =>
          row.beneficiaryId === beneficiaryId && row.periodId === periodId,
      )
      .slice(-5);
  }
  async historyPage(
    { beneficiaryId }: Omit<RiskTarget, 'periodId'>,
    query: RiskHistoryQuery,
    hidden: readonly RiskDimension[],
  ) {
    const rows = this.history
      .filter(
        (row) =>
          row.beneficiaryId === beneficiaryId &&
          (!query.periodId || row.periodId === query.periodId) &&
          (!query.dimension || row.dimension === query.dimension) &&
          !hidden.includes(row.dimension),
      )
      .reverse();
    const offset = (query.page - 1) * query.limit;
    return {
      data: rows.slice(offset, offset + query.limit),
      total: rows.length,
    };
  }
  readonly statuses = new Map<string, BeneficiaryStatus>();
  async statusOf(beneficiaryId: string) {
    return this.statuses.get(beneficiaryId) ?? BeneficiaryStatus.ACTIVE;
  }
  async load({
    iesId,
    beneficiaryId,
    periodId,
  }: RiskTarget): Promise<RiskContext | null> {
    const bundle = await this.tracking.findByBeneficiaryAndPeriod(
      iesId,
      beneficiaryId,
      periodId,
    );
    if (!bundle) return null;
    const { record, englishRecord } = bundle;
    return {
      previous: this.history
        .filter(
          (row) =>
            row.beneficiaryId === beneficiaryId && row.periodId === periodId,
        )
        .slice(-5),
      versionId: record.versionId,
      globalRules: [],
      globalPolicy: this.policies.settings.get(null),
      localPolicy: this.policies.settings.get(iesId),
      versionRules: [],
      sources: {
        academic: {
          estimated: record.estimatedGrade,
          final: record.finalGrade,
          normalized: record.normalizedGrade,
          attendance: record.attendancePct,
          failed: record.failedSubjects,
          english: englishRecord?.passed ?? null,
          status: record.academicStatus,
          subjects: [],
          indicators: [],
        },
        scale: { min: 0, max: 5 },
        interviews: 0,
        report: null,
        promotion: null,
        plans: [],
      },
    };
  }
  async append(rows: StoredAssessment[]) {
    this.history.push(...rows);
  }
  async syncAlert(row: StoredAssessment) {
    this.alerts.push(row);
  }
  async pending() {
    return [];
  }
  async fail() {
    return null;
  }
  async finish() {
    throw new Error('No jobs are scheduled by this fixture.');
  }
}
