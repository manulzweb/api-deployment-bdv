import { it, describe, vi, expect } from 'vitest';
import { Logger } from '@nestjs/common';
import type { RiskContext, RiskDao } from '../dao/risk.dao.js';
import { RiskEngine } from './risk-engine.service.js';
import { RiskWorker } from './risk-worker.service.js';
import { PermanentJobError } from '../../../common/ports/job-queue.js';
import { RISK_MAX_ATTEMPTS } from '../../../config/background-jobs.js';
import { RecordingJobQueue } from '../../../../test/support/recording-ports.js';
import {
  RiskAggregation,
  RiskDimension,
  BeneficiaryStatus,
  RiskLevel,
  RiskTrend,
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
      promotion: null,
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
    statusOf: vi
      .fn<RiskDao['statusOf']>()
      .mockResolvedValue(BeneficiaryStatus.ACTIVE),
    load: vi.fn<RiskDao['load']>().mockResolvedValue(context),
    append: vi.fn<RiskDao['append']>().mockResolvedValue(undefined),
    syncAlert: vi.fn<RiskDao['syncAlert']>().mockResolvedValue(undefined),
    pending: vi.fn<RiskDao['pending']>().mockResolvedValue([job]),
    finish: vi.fn<RiskDao['finish']>().mockResolvedValue(undefined),
    fail: vi.fn<RiskDao['fail']>().mockResolvedValue(1),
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
  it('compares with the previous cutoff, whatever else changes later', async () => {
    const { context, engine } = setup();
    context.localPolicy = undefined;
    context.versionRules = [];
    context.globalRules = [];
    const sheet = {
      estimated: null,
      final: null,
      normalized: 95,
      attendance: null,
      failed: null,
      english: null,
      status: null,
      subjects: [],
      indicators: [],
    };
    context.sources.report = null;
    context.sources.academic = { ...sheet, cutoffs: 1 };
    const first = (await engine.recalculate(target)) ?? [];
    expect(first.at(-1)?.trend).toBeNull();

    context.previous = first;
    context.sources.academic = { ...sheet, normalized: 50, cutoffs: 2 };
    const second = (await engine.recalculate(target)) ?? [];
    expect(second.at(-1)?.trend).toBe(RiskTrend.WORSENING);

    // Another change within the same cutoff keeps comparing with cutoff 1.
    context.previous = [...second, ...first];
    context.sources.academic = { ...sheet, normalized: 40, cutoffs: 2 };
    const third = (await engine.recalculate(target)) ?? [];
    expect(third.at(-1)?.trend).toBe(RiskTrend.WORSENING);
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
  it('drops the job of someone no longer followed', async () => {
    const { dao, engine } = setup();
    dao.statusOf.mockResolvedValue(BeneficiaryStatus.WITHDRAWN);
    await engine.process(job);
    expect(dao.load).not.toHaveBeenCalled();
    expect(dao.append).not.toHaveBeenCalled();
    expect(dao.finish).toHaveBeenCalledWith(job, tx);
  });
  it('queues each pending job under its revision and throws the failed ones', async () => {
    const { dao, engine } = setup();
    dao.append.mockRejectedValueOnce(new Error('failed insert'));
    const next = { ...job, revision: 'v2' };
    dao.pending.mockResolvedValue([job, next]);
    const logger = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    try {
      const queue = new RecordingJobQueue();
      const worker = new RiskWorker(dao, engine, queue);
      await worker.dispatch();
      expect(queue.jobs).toEqual([
        { name: 'risk-evaluation', id: 'v1', data: job },
        { name: 'risk-evaluation', id: 'v2', data: next },
      ]);
      dao.fail.mockResolvedValueOnce(1);
      await expect(worker.evaluate(job)).rejects.toThrow('failed insert');
      await worker.evaluate(next);
      expect(dao.finish).toHaveBeenCalledExactlyOnceWith(next, tx);
      expect(dao.fail).toHaveBeenCalledExactlyOnceWith(job, expect.any(String));
      expect(logger).not.toHaveBeenCalled();
    } finally {
      logger.mockRestore();
    }
  });
  it('reports an error only when the job runs out of attempts', async () => {
    const { dao, engine } = setup();
    dao.load.mockRejectedValue(new Error('broken source'));
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    try {
      const worker = new RiskWorker(dao, engine, new RecordingJobQueue());
      dao.fail.mockResolvedValueOnce(null);
      await worker.evaluate(job);
      expect(warn).toHaveBeenCalledOnce();
      dao.fail.mockResolvedValueOnce(RISK_MAX_ATTEMPTS - 1);
      await expect(worker.evaluate(job)).rejects.toThrow('broken source');
      expect(error).not.toHaveBeenCalled();
      dao.fail.mockResolvedValueOnce(RISK_MAX_ATTEMPTS);
      await expect(worker.evaluate(job)).rejects.toThrow(PermanentJobError);
      expect(error).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('attempt 5 of 5'),
      );
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });
  it('alerts on a critical observation that the weighted level hides', async () => {
    const { context, dao, engine } = setup();
    context.globalRules = [];
    context.versionRules = [];
    context.localPolicy = {
      ...initialPolicy,
      mode: RiskAggregation.WEIGHTED,
    };
    context.sources.report = 'ON_ALERT';
    context.sources.academic = {
      estimated: null,
      final: null,
      normalized: 95,
      attendance: 100,
      failed: 0,
      english: null,
      status: null,
      subjects: [],
      indicators: [
        { dimension: 'LIFE_PROJECT', indicator: 'ACTION_PLAN', value: 'HIGH' },
      ],
    };
    const overall = (await engine.recalculate(target))?.at(-1);
    expect(overall?.level).toBe(RiskLevel.LOW);
    expect(overall?.appliedRules).toMatchObject({
      critical: ['Self-report is ON_ALERT.'],
    });
    expect(dao.syncAlert).toHaveBeenCalledExactlyOnceWith(
      overall,
      ['Self-report is ON_ALERT.'],
      tx,
    );
  });
  it('alerts on a student who was not promoted even without weighted data', async () => {
    const { context, dao, engine } = setup();
    context.globalRules = [];
    context.versionRules = [];
    context.localPolicy = {
      ...initialPolicy,
      weights: {
        ACADEMIC: 0,
        WELLBEING: 100,
        LIFE_PROJECT: 0,
        CONDONATION: 0,
      },
    };
    context.sources.report = null;
    context.sources.promotion = 'NOT_PROMOTED';
    const rows = await engine.recalculate(target);
    expect(rows?.[0].level).toBe(RiskLevel.HIGH);
    expect(rows?.at(-1)?.level).toBe(RiskLevel.NO_DATA);
    expect(dao.syncAlert).toHaveBeenCalledExactlyOnceWith(
      rows?.at(-1),
      ['Beneficiary was not promoted.'],
      tx,
    );
  });
  it('recalculates a closed period in its own transaction when given none', async () => {
    const { dao, engine } = setup();
    await engine.recalculateClosed(target);
    expect(dao.load).toHaveBeenCalledExactlyOnceWith(
      { ...target, includeClosed: true },
      tx,
    );
  });
  it('stores no critical key without critical observations', async () => {
    const { engine } = setup();
    const overall = (await engine.recalculate(target))?.at(-1);
    expect(overall?.appliedRules).not.toHaveProperty('critical');
  });
});
