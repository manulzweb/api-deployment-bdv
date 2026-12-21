import { RISK_TRACKED_STATUSES } from '../rules/risk-defaults.js';
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { RiskDimension, RiskLevel } from '../../../common/enums/index.js';
import {
  RiskEvaluator,
  type RiskEvaluationRequest,
} from '../../../common/ports/risk-evaluator.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { RiskDao, type RiskContext, type RiskJob } from '../dao/risk.dao.js';
import {
  calculateRisk,
  latestOfPeriod,
  resolveRules,
} from '../rules/calculate-risk.js';
import { collectSignals, criticalReasons } from '../rules/collect-signals.js';
import { initialPolicy } from '../rules/risk-defaults.js';
import type { RiskTarget, StoredAssessment } from '../risk.types.js';

/** Submitted cutoffs a stored assessment was calculated with. */
function cutoffsOf({ appliedRules }: StoredAssessment): number {
  const { cutoffs } = appliedRules as { cutoffs?: unknown };
  return typeof cutoffs === 'number' ? cutoffs : 0;
}

function calculate(periodId: string, context: RiskContext) {
  const {
    localPolicy,
    globalPolicy,
    globalRules,
    versionRules,
    sources,
    versionId,
    previous,
  } = context;
  const rules = resolveRules([
    globalRules,
    globalPolicy?.rules ?? [],
    versionRules,
    localPolicy?.rules ?? [],
  ]);
  const cutoffs = sources.academic?.cutoffs ?? 0;
  // Section 8.3: compare with the previous cutoff or period, so that other
  // changes within the same cutoff do not erase the trend.
  const reference = previous.filter(
    (row) => row.periodId !== periodId || cutoffsOf(row) < cutoffs,
  );
  return calculateRisk(
    {
      cutoffs,
      signals: collectSignals(sources),
      rules,
      versionId,
      policy: localPolicy ?? globalPolicy ?? initialPolicy,
    },
    reference,
  );
}

/** Replays, retries and draft saves must not erase a real trend. */
function snapshot(
  { beneficiaryId, periodId }: RiskTarget,
  context: RiskContext,
): StoredAssessment[] {
  const results = calculate(periodId, context);
  const current = latestOfPeriod(context.previous, periodId);
  const unchanged = results.every((row) =>
    current.some(
      (p) =>
        p.dimension === row.dimension &&
        p.level === row.level &&
        p.score === row.score &&
        isDeepStrictEqual(p.appliedRules, row.appliedRules),
    ),
  );
  if (unchanged) return [];
  const calculatedAt = new Date(
    Math.max(Date.now(), ...current.map((p) => p.calculatedAt.getTime() + 1)),
  );
  return results.map((row) => ({
    ...row,
    id: randomUUID(),
    beneficiaryId,
    periodId,
    calculatedAt,
  }));
}

/** All dimensions and the overall alert share the tenant transaction. */
@Injectable()
export class RiskEngine extends RiskEvaluator {
  constructor(
    private readonly dao: RiskDao,
    private readonly transactions: TenantTransactionRunner,
  ) {
    super();
  }
  async evaluateAcademicRisk(target: RiskEvaluationRequest, tx?: Transaction) {
    if (tx !== undefined) {
      await this.evaluate(target, tx);
      return;
    }
    await this.recalculate(target);
  }
  recalculate(target: RiskTarget, transaction?: Transaction) {
    if (transaction) return this.evaluate(target, transaction);
    return this.transactions.run(target.iesId, (tx) =>
      this.evaluate(target, tx),
    );
  }
  /**
   * Recalculates a period even when it is already closed: promotions are
   * registered after the closure.
   */
  recalculateClosed(target: RiskTarget, transaction?: Transaction) {
    const closed = { ...target, includeClosed: true };
    if (transaction) return this.evaluate(closed, transaction);
    return this.transactions.run(target.iesId, (tx) =>
      this.evaluate(closed, tx),
    );
  }
  /**
   * A queued job of someone who left the program or finished it is dropped:
   * their risk is no longer followed.
   */
  async process(job: RiskJob) {
    const status = await this.dao.statusOf(job.beneficiaryId, job.iesId);
    const tracked = !!status && RISK_TRACKED_STATUSES.includes(status);
    await this.transactions.run(job.iesId, async (tx) => {
      if (tracked) await this.evaluate(job, tx);
      await this.dao.finish(job, tx);
    });
  }
  private async evaluate(
    target: RiskTarget & { includeClosed?: boolean },
    tx: Transaction,
  ) {
    const context = await this.dao.load(target, tx);
    if (!context) return null;
    const rows = snapshot(target, context);
    if (!rows.length) return latestOfPeriod(context.previous, target.periodId);
    await this.dao.append(rows, tx);
    const overall = rows.find((row) => row.dimension === RiskDimension.OVERALL);
    const reasons = criticalReasons(collectSignals(context.sources));
    // Missing observations are not evidence of recovery.
    if (overall && (overall.level !== RiskLevel.NO_DATA || reasons.length))
      await this.dao.syncAlert(overall, reasons, tx);
    return rows;
  }
}
