import { describe, expect, it, vi } from 'vitest';
import {
  BeneficiaryStatus,
  PeriodStatus,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import { InProcessEventPublisher } from '../../../common/ports/in-process-event-publisher.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import {
  BENEFICIARY_REGISTERED_EVENT,
  BENEFICIARY_STATUS_CHANGED_EVENT,
} from '../../beneficiaries/beneficiaries.types.js';
import {
  InMemoryEffectiveGradingModelDao,
  InMemoryTrackingRecordDao,
} from '../../../../test/fakes/in-memory-tracking.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../../../test/fakes/recording-ports.js';
import { BeneficiaryEventsListener } from './beneficiary-events.listener.js';

/** Fails the test where a sheet should exist. */
function fail(): never {
  throw new Error('Expected a tracking sheet.');
}

const IES = 'ies-1';
const PERIOD = 'period-1';
const BENEFICIARY = 'ben-1';

describe('BeneficiaryEventsListener', () => {
  function setup(status: BeneficiaryStatus = BeneficiaryStatus.ACTIVE) {
    const bus = new InProcessEventPublisher();
    const trackingDao = new InMemoryTrackingRecordDao();
    const effectiveModels = new InMemoryEffectiveGradingModelDao();
    const transactions = new FakeTenantTransactionRunner();
    const audit = new RecordingAuditLogger();
    const canWriteGrades = vi.fn().mockResolvedValue(true);
    const findAll = vi.fn().mockResolvedValue({
      data: [{ id: PERIOD, status: PeriodStatus.OPEN }],
    });
    const setStatus = (next: BeneficiaryStatus) =>
      trackingDao.seedBeneficiary({
        id: BENEFICIARY,
        iesId: IES,
        programId: 'prog-1',
        currentSemester: 2,
        status: next,
        fullName: 'Student',
        documentNumber: '1001',
        programName: 'Engineering',
      });
    setStatus(status);

    effectiveModels.registerPeriod(PERIOD, new Date('2027-02-01T05:00:00Z'));
    effectiveModels.assign({
      iesId: IES,
      programId: null,
      versionId: 'ver-ies',
      fromPeriodId: PERIOD,
      toPeriodId: null,
    });

    // The service decides the model and creates the sheet; this fake keeps
    // its contract (idempotent, `null` without a model) over the in-memory DAO.
    const createForPromotion = vi.fn(
      async (params: {
        iesId: string;
        beneficiaryId: string;
        periodId: string;
        programId: string;
        semester: number;
      }) => {
        const existing = await trackingDao.findByBeneficiaryAndPeriod(
          params.iesId,
          params.beneficiaryId,
          params.periodId,
        );
        if (existing) return { record: existing.record, created: false };
        const versionId = await effectiveModels.findEffectiveVersionId(params);
        if (!versionId) return null;
        const created = await trackingDao.create({ ...params, versionId });
        return { record: created.record, created: true };
      },
    );

    const listener = new BeneficiaryEventsListener(
      bus,
      trackingDao,
      { findAll } as never,
      { canWriteGrades } as never,
      { createForPromotion } as never,
      transactions,
      audit,
    );
    listener.onModuleInit();

    const sheet = () =>
      trackingDao.findByBeneficiaryAndPeriod(IES, BENEFICIARY, PERIOD);
    return {
      bus,
      trackingDao,
      effectiveModels,
      audit,
      transactions,
      canWriteGrades,
      createForPromotion,
      setStatus,
      sheet,
    };
  }

  const registered = {
    beneficiaryId: BENEFICIARY,
    iesId: IES,
    programId: 'prog-1',
    cohortYear: 2027,
    userId: 'admin-1',
    occurredAt: new Date().toISOString(),
  };
  const changed = {
    beneficiaryId: BENEFICIARY,
    iesId: IES,
    from: BeneficiaryStatus.ACTIVE,
    to: BeneficiaryStatus.WITHDRAWN,
    effectiveDate: '2027-03-01',
    userId: 'admin-1',
    occurredAt: new Date().toISOString(),
  };

  it('opens the sheet of a new beneficiary with the model of the IES, once', async () => {
    const { bus, sheet, createForPromotion } = setup();

    await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);

    expect((await sheet())?.record.versionId).toBe('ver-ies');
    // The second event finds the sheet and creates nothing.
    expect(createForPromotion).toHaveBeenCalledTimes(1);
  });

  it('prefers the model of the program over the one of the IES', async () => {
    const { bus, sheet, effectiveModels } = setup();
    effectiveModels.assign({
      iesId: IES,
      programId: 'prog-1',
      versionId: 'ver-program',
      fromPeriodId: PERIOD,
      toPeriodId: null,
    });

    await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);

    expect((await sheet())?.record.versionId).toBe('ver-program');
  });

  it('opens no sheet without a model, without a writable period or for a suspended beneficiary', async () => {
    const withoutModel = setup();
    withoutModel.createForPromotion.mockResolvedValueOnce(null);
    await withoutModel.bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    expect(await withoutModel.sheet()).toBeNull();

    const closed = setup();
    closed.canWriteGrades.mockResolvedValue(false);
    await closed.bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    expect(closed.createForPromotion).not.toHaveBeenCalled();

    const suspended = setup(BeneficiaryStatus.SUSPENDED);
    await suspended.bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    expect(await suspended.sheet()).toBeNull();
  });

  it.each([
    BeneficiaryStatus.SUSPENDED,
    BeneficiaryStatus.WITHDRAWN,
    BeneficiaryStatus.GRADUATED,
  ])(
    'closes the pending sheet without inventing grades when the beneficiary is %s',
    async (status) => {
      const { bus, sheet, audit, setStatus } = setup();
      await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
      setStatus(status);

      await bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);

      const { record } = (await sheet()) ?? fail();
      expect(record.status).toBe(TrackingRecordStatus.CLOSED);
      expect(record.closedAt).toBeInstanceOf(Date);
      expect(record.finalGrade).toBeNull();
      expect(record.academicStatus).toBeNull();
      expect(audit.entries.at(-1)).toMatchObject({
        action: AuditAction.STATUS_CHANGE,
        entityId: record.id,
        studentId: BENEFICIARY,
        iesId: IES,
        oldValue: { status: TrackingRecordStatus.OPEN },
        newValue: { status: TrackingRecordStatus.CLOSED },
      });
    },
  );

  it('is idempotent: a duplicated event neither writes nor audits again', async () => {
    const { bus, audit, setStatus } = setup();
    await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    setStatus(BeneficiaryStatus.WITHDRAWN);
    const before = audit.entries.length;

    await bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);
    await bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);

    expect(audit.entries.length - before).toBe(1);
  });

  it('decides from the current status, so a late event of an old change does nothing', async () => {
    const { bus, sheet, audit } = setup();
    await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    const before = audit.entries.length;

    // The beneficiary is ACTIVE now; the event announces an outdated change.
    await bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);

    expect((await sheet())?.record.status).toBe(TrackingRecordStatus.OPEN);
    expect(audit.entries.length).toBe(before);
  });

  it('returns to correction the sheet closed by status when the beneficiary resumes', async () => {
    const { bus, sheet, setStatus } = setup();
    await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    setStatus(BeneficiaryStatus.SUSPENDED);
    await bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);
    setStatus(BeneficiaryStatus.ACTIVE);

    await bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);
    await bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);

    const { record } = (await sheet()) ?? fail();
    expect(record.status).toBe(TrackingRecordStatus.CORRECTION_PENDING);
    expect(record.closedAt).toBeNull();
    expect(record.returnComment).toMatch(/ACTIVE again/);
  });

  it('does not reopen a regular closure (it has a final grade)', async () => {
    const { bus, sheet, trackingDao } = setup();
    await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    const { record } = (await sheet()) ?? fail();
    await trackingDao.updateComputedFields(IES, record.id, {
      estimatedGrade: 4,
      finalGrade: 4,
      normalizedGrade: 80,
      academicStatus: null,
    });
    await trackingDao.updateStatus(IES, record.id, {
      status: TrackingRecordStatus.CLOSED,
      closedAt: new Date(),
    });

    await bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);

    expect((await sheet())?.record.status).toBe(TrackingRecordStatus.CLOSED);
  });

  it('ignores an unknown beneficiary', async () => {
    const { bus, audit } = setup();

    await expect(
      bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, {
        ...changed,
        beneficiaryId: 'ghost',
      }),
    ).resolves.toBeUndefined();

    expect(audit.entries).toHaveLength(0);
  });

  it('keeps the sheet as it was when the transaction fails', async () => {
    const { bus, sheet, setStatus, transactions } = setup();
    await bus.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    setStatus(BeneficiaryStatus.WITHDRAWN);
    transactions.failWith = new Error('database down');

    await expect(
      bus.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed),
    ).resolves.toBeUndefined();

    expect((await sheet())?.record.status).toBe(TrackingRecordStatus.OPEN);
  });
});
