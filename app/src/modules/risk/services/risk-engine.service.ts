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
import { calculateRisk, resolveRules } from '../rules/calculate-risk.js';
import { collectSignals } from '../rules/collect-signals.js';
import { initialPolicy } from '../rules/risk-defaults.js';
import type { RiskTarget, StoredAssessment } from '../risk.types.js';

function calculate(context: RiskContext) {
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
  return calculateRisk(
    {
      signals: collectSignals(sources),
      rules,
      versionId,
      policy: localPolicy ?? globalPolicy ?? initialPolicy,
    },
    previous,
  );
}

/** Replays, retries and draft saves must not erase a real trend. */
function snapshot(
  { beneficiaryId, periodId }: RiskTarget,
  context: RiskContext,
): StoredAssessment[] {
  const results = calculate(context);
  const current = context.previous.filter((p) => p.periodId === periodId);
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
  process(job: RiskJob) {
    return this.transactions.run(job.iesId, async (tx) => {
      await this.evaluate(job, tx);
      await this.dao.finish(job, tx);
    });
  }
  private async evaluate(target: RiskTarget, tx: Transaction) {
    const context = await this.dao.load(target, tx);
    if (!context) return null;
    const rows = snapshot(target, context);
    if (!rows.length)
      return context.previous.filter((row) => row.periodId === target.periodId);
    await this.dao.append(rows, tx);
    const overall = rows.find((row) => row.dimension === RiskDimension.OVERALL);
    // Missing observations are not evidence of recovery.
    if (overall && overall.level !== RiskLevel.NO_DATA)
      await this.dao.syncAlert(overall, tx);
    return rows;
  }
}
