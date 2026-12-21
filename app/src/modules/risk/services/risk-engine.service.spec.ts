import { it, describe, vi, expect } from 'vitest';
import { Logger } from '@nestjs/common';
import type { RiskContext, RiskDao } from '../dao/risk.dao.js';
import { RiskEngine } from './risk-engine.service.js';
import { RiskWorker } from './risk-worker.service.js';
import {
  RiskDimension,
  RiskLevel,
  RuleOperator,
} from '../../../common/enums/index.js';
import { initialPolicy } from '../rules/risk-defaults.js';

const target = { iesId: 'a', beneficiaryId: 'student', periodId: 'p1' };
const job = { ...target, revision: 'v1' };
const tx = {};
const rule = {
  dimension: RiskDimension.WELLBEING,
  indicator: 'self_report',
  operator: RuleOperator.GTE,
  value: 1,
  level: RiskLevel.HIGH,
} as const;
function setup() {
  const context: RiskContext = {
    sources: {
      report: 'POSITIVE',
      academic: null,
      interviews: 0,
      plans: [],
      scale: null,
    },
    versionId: null,
    globalRules: [rule],
    versionRules: [{ ...rule, level: RiskLevel.MODERATE }],
    previous: [],
    localPolicy: {
      ...initialPolicy,
      rules: [{ ...rule, level: RiskLevel.LOW }],
    },
  };
  const dao = {
    institutionOf: vi.fn<RiskDao['institutionOf']>(),
    periodExists: vi.fn<RiskDao['periodExists']>(),
    current: vi.fn<RiskDao['current']>(),
    historyPage: vi.fn<RiskDao['historyPage']>(),
    load: vi.fn<RiskDao['load']>().mockResolvedValue(context),
    append: vi.fn<RiskDao['append']>().mockResolvedValue(undefined),
    syncAlert: vi.fn<RiskDao['syncAlert']>().mockResolvedValue(undefined),
    pending: vi.fn<RiskDao['pending']>().mockResolvedValue([job]),
    finish: vi.fn<RiskDao['finish']>().mockResolvedValue(undefined),
  };
  const engine = new RiskEngine(dao, {
    run: async (id, work) => {
      expect(id).toBe(target.iesId);
      return work(tx);
    },
  });
  return { context, dao, engine };
}
describe('RiskEngine', () => {
  it('prefers local rules, then version rules, then global rules', async () => {
    const { context, engine } = setup();
    expect((await engine.recalculate(target))?.at(-1)?.level).toBe(
      RiskLevel.LOW,
    );
    context.localPolicy = undefined;
    expect((await engine.recalculate(target))?.at(-1)?.level).toBe(
      RiskLevel.MODERATE,
    );
    context.versionRules = [];
    expect((await engine.recalculate(target))?.at(-1)?.level).toBe(
      RiskLevel.HIGH,
    );
  });
  it('does not duplicate a snapshot or reset the trend on a retry', async () => {
    const { context, dao, engine } = setup();
    context.previous = (await engine.recalculate(target)) ?? [];
    await engine.process(job);
    expect(dao.append).toHaveBeenCalledTimes(1);
    expect(dao.syncAlert).toHaveBeenCalledTimes(1);
    expect(dao.finish).toHaveBeenCalledWith(job, tx);
  });
  it('does not resolve an alert when observations disappear', async () => {
    const { dao, context, engine } = setup();
    context.sources.report = 'ON_ALERT';
    context.localPolicy = undefined;
    context.versionRules = [];
    context.previous = (await engine.recalculate(target)) ?? [];
    expect(context.previous.at(-1)?.level).toBe(RiskLevel.HIGH);
    context.sources.report = null;
    expect((await engine.recalculate(target))?.at(-1)?.level).toBe(
      RiskLevel.NO_DATA,
    );
    expect(dao.syncAlert).toHaveBeenCalledTimes(1);
  });
  it('ignores a job for a closed period or missing student', async () => {
    const { dao, engine } = setup();
    dao.load.mockResolvedValue(null);
    await engine.process(job);
    expect(dao.append).not.toHaveBeenCalled();
    expect(dao.finish).toHaveBeenCalledWith(job, tx);
  });
  it('leaves failed jobs for retry and continues processing later jobs', async () => {
    const { dao, engine } = setup();
    dao.append.mockRejectedValueOnce(new Error('failed insert'));
    const next = { ...job, revision: 'v2' };
    dao.pending.mockResolvedValue([job, next]);
    const logger = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    try {
      await new RiskWorker(dao, engine).drain();
      expect(dao.finish).toHaveBeenCalledExactlyOnceWith(next, tx);
      expect(logger).toHaveBeenCalledOnce();
    } finally {
      logger.mockRestore();
    }
  });
});
