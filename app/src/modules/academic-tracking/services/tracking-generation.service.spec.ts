import { describe, expect, it, vi } from 'vitest';
import {
  InMemoryEffectiveGradingModelDao,
  InMemoryTrackingRecordDao,
} from '../../../../test/fakes/in-memory-tracking.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../../../test/fakes/recording-ports.js';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { TrackingGenerationService } from './tracking-generation.service.js';
import { TrackingSweep } from './tracking-sweep.service.js';

const TARGET = { iesId: 'ies-1', periodId: 'period-1' };

function setup(students: number) {
  const dao = new InMemoryTrackingRecordDao();
  const models = new InMemoryEffectiveGradingModelDao();
  const transactions = new FakeTenantTransactionRunner();
  const audit = new RecordingAuditLogger();
  for (let index = 0; index < students; index++) {
    dao.seedBeneficiary({
      id: `student-${String(index).padStart(4, '0')}`,
      iesId: TARGET.iesId,
      programId: 'program-1',
      currentSemester: 1,
      status: BeneficiaryStatus.ACTIVE,
      fullName: `Student ${index}`,
      documentNumber: String(index),
      programName: 'Engineering',
    });
  }
  const assign = () =>
    models.assign({
      iesId: TARGET.iesId,
      programId: null,
      versionId: 'version-1',
      fromPeriodId: TARGET.periodId,
      toPeriodId: null,
    });
  const service = new TrackingGenerationService(
    dao,
    dao,
    models,
    transactions,
    audit,
  );
  return { dao, transactions, audit, assign, service };
}

describe('TrackingGenerationService', () => {
  it('saves the sheets in batches and creates none on a second run', async () => {
    const { transactions, audit, assign, service } = setup(450);
    assign();
    const run = vi.spyOn(transactions, 'run');

    expect(await service.generateForIes(TARGET, null)).toBe(450);
    expect(run).toHaveBeenCalledTimes(3);
    expect(audit.entries).toHaveLength(450);
    expect(await service.generateForIes(TARGET, null)).toBe(0);
  });

  it('keeps what it saved when a batch fails, and completes it later', async () => {
    const { dao, assign, service } = setup(450);
    assign();
    const create = dao.createManyForPeriod.bind(dao);
    vi.spyOn(dao, 'createManyForPeriod')
      .mockImplementationOnce(create)
      .mockRejectedValueOnce(new Error('the process stopped'));

    await expect(service.generateForIes(TARGET, null)).rejects.toThrow();
    expect(await service.generateForIes(TARGET, null)).toBe(250);
  });

  it('creates the sheets once the model is assigned', async () => {
    const { assign, service } = setup(201);

    expect(await service.generateForIes(TARGET, null)).toBe(0);
    assign();
    expect(await service.generateForIes(TARGET, null)).toBe(201);
  });

  it('stops if the period closes in the middle', async () => {
    const { dao, assign, service } = setup(450);
    assign();
    vi.spyOn(dao, 'holdOpenPeriod')
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    expect(await service.generateForIes(TARGET, null)).toBe(200);
  });
});

describe('TrackingSweep', () => {
  it('goes on with the other IES when one fails', async () => {
    const generateForIes = vi
      .fn()
      .mockRejectedValueOnce(new Error('schema is migrating'))
      .mockResolvedValueOnce(3);
    const other = { ...TARGET, iesId: 'ies-2' };
    const sweep = new TrackingSweep(
      { findTargets: async () => [TARGET, other] } as never,
      { generateForIes } as never,
    );

    await sweep.generateMissing();
    expect(generateForIes).toHaveBeenLastCalledWith(other, null);
  });
});
