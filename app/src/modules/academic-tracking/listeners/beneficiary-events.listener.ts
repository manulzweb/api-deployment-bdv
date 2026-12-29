import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  BeneficiaryStatus,
  PeriodStatus,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { EventSubscriber } from '../../../common/ports/event-subscriber.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import { describeError } from '../../../common/utils/error-details.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import { AcademicPeriodsService } from '../../academic-periods/services/academic-periods.service.js';
import { PeriodIesService } from '../../academic-periods/services/period-ies.service.js';
import {
  BENEFICIARY_REGISTERED_EVENT,
  BENEFICIARY_STATUS_CHANGED_EVENT,
  type BeneficiaryRegisteredEvent,
  type BeneficiaryStatusChangedEvent,
} from '../../beneficiaries/beneficiaries.types.js';
import {
  TRACKING_RECORD_AUDIT_ENTITY,
  type TrackingRecord,
} from '../academic-tracking.types.js';
import {
  TrackingRecordDao,
  type BeneficiaryTarget,
} from '../dao/tracking-record.dao.js';
import { TrackingRecordsService } from '../services/tracking-records.service.js';

/** Open periods are few; one page is more than a program will ever have. */
const OPEN_PERIODS_LIMIT = 100;

const RESUMED_COMMENT =
  'The beneficiary is ACTIVE again: complete the sheet that was closed without grades.';

/**
 * Keeps the sheets of the open periods in line with the beneficiary
 * (`beneficiary.registered` and `beneficiary.status-changed`):
 *
 * - ACTIVE: opens the missing sheet with the grading model of the program or,
 *   failing that, of the IES, and returns to correction the sheet that a
 *   previous suspension or withdrawal closed without grades. The sheet makes
 *   the risk engine queue the initial assessment (`NO_DATA`, "no information").
 * - SUSPENDED, WITHDRAWN or GRADUATED: closes the sheet that is still pending,
 *   without writing any grade. A closed sheet is frozen, and a sheet closed
 *   this way has no final grade, which tells it apart from a regular closure.
 *
 * The handler decides from the current status of the beneficiary, never from
 * the payload, so a duplicated, late or out-of-order event does the same as
 * the first one. Closed periods are never touched.
 */
@Injectable()
export class BeneficiaryEventsListener implements OnModuleInit {
  private readonly logger = new Logger(BeneficiaryEventsListener.name);

  constructor(
    private readonly events: EventSubscriber,
    private readonly trackingDao: TrackingRecordDao,
    private readonly periods: AcademicPeriodsService,
    private readonly periodIes: PeriodIesService,
    private readonly records: TrackingRecordsService,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  onModuleInit(): void {
    this.events.subscribe(BENEFICIARY_REGISTERED_EVENT, (payload) =>
      this.handleSafely(payload as BeneficiaryRegisteredEvent),
    );
    this.events.subscribe(BENEFICIARY_STATUS_CHANGED_EVENT, (payload) =>
      this.handleSafely(payload as BeneficiaryStatusChangedEvent),
    );
  }

  /**
   * Reconciles the sheets of one beneficiary with its current status and
   * returns how many sheets it created, closed or returned for correction.
   */
  async reconcile(beneficiaryId: string, userId: string): Promise<number> {
    const beneficiary =
      await this.trackingDao.findBeneficiaryTarget(beneficiaryId);
    if (!beneficiary) {
      this.logger.warn(
        `Beneficiary ${beneficiaryId} not found; event skipped.`,
      );
      return 0;
    }
    const { data: periods } = await this.periods.findAll({
      page: 1,
      limit: OPEN_PERIODS_LIMIT,
      status: PeriodStatus.OPEN,
    });
    let changed = 0;
    for (const period of periods) {
      const writable = await this.periodIes.canWriteGrades({
        periodId: period.id,
        iesId: beneficiary.iesId,
      });
      if (!writable) continue;
      changed += await this.reconcilePeriod(beneficiary, period.id, userId);
    }
    return changed;
  }

  private async handleSafely(event: {
    beneficiaryId: string;
    userId: string;
  }): Promise<void> {
    try {
      await this.reconcile(event.beneficiaryId, event.userId);
    } catch (error) {
      this.logger.error(
        `Sheets of beneficiary ${event.beneficiaryId} not reconciled: ${describeError(error)}`,
      );
    }
  }

  private async reconcilePeriod(
    beneficiary: BeneficiaryTarget,
    periodId: string,
    userId: string,
  ): Promise<number> {
    const existing = await this.trackingDao.findByBeneficiaryAndPeriod(
      beneficiary.iesId,
      beneficiary.id,
      periodId,
    );
    if (beneficiary.status !== BeneficiaryStatus.ACTIVE) {
      if (!existing || existing.record.status === TrackingRecordStatus.CLOSED)
        return 0;
      return this.moveSheet(beneficiary, existing.record, userId, {
        from: (record) => record.status !== TrackingRecordStatus.CLOSED,
        update: {
          status: TrackingRecordStatus.CLOSED,
          closedAt: new Date(),
        },
        reason: `Beneficiary is ${beneficiary.status}: the pending sheet was closed without grades.`,
      });
    }
    if (!existing) return this.openSheet(beneficiary, periodId, userId);
    if (!isClosedWithoutGrades(existing.record)) return 0;
    return this.moveSheet(beneficiary, existing.record, userId, {
      from: isClosedWithoutGrades,
      update: {
        status: TrackingRecordStatus.CORRECTION_PENDING,
        returnComment: RESUMED_COMMENT,
        closedAt: null,
      },
      reason:
        'Beneficiary is ACTIVE again: the sheet was returned for correction.',
    });
  }

  /** Idempotent: an existing sheet is kept, and a missing model skips it. */
  private async openSheet(
    beneficiary: BeneficiaryTarget,
    periodId: string,
    userId: string,
  ): Promise<number> {
    const opened = await this.records.createForPromotion({
      iesId: beneficiary.iesId,
      beneficiaryId: beneficiary.id,
      periodId,
      programId: beneficiary.programId,
      semester: beneficiary.currentSemester,
      userId,
      requireAssignedModel: false,
    });
    if (!opened) {
      this.logger.warn(
        `No grading model for beneficiary ${beneficiary.id} in period ${periodId}; no sheet opened.`,
      );
      return 0;
    }
    return opened.created ? 1 : 0;
  }

  /**
   * Changes the status of a sheet under its row lock and only if it still is
   * in the state the decision was made for and the period has not closed.
   */
  private moveSheet(
    beneficiary: BeneficiaryTarget,
    { id: recordId, periodId }: TrackingRecord,
    userId: string,
    change: {
      from: (record: TrackingRecord) => boolean;
      update: Parameters<TrackingRecordDao['updateStatus']>[2];
      reason: string;
    },
  ): Promise<number> {
    const { iesId } = beneficiary;
    return this.transactions.run(iesId, async (tx) => {
      const target = { iesId, periodId };
      if (!(await this.trackingDao.holdOpenPeriod(target, tx))) return 0;
      const locked = await this.trackingDao.findByIdInIesForUpdate(
        iesId,
        recordId,
        tx,
      );
      if (!locked || !change.from(locked.record)) return 0;
      const updated = await this.trackingDao.updateStatus(
        iesId,
        recordId,
        change.update,
        tx,
      );
      await this.audit.record(
        {
          userId,
          action: AuditAction.STATUS_CHANGE,
          entity: TRACKING_RECORD_AUDIT_ENTITY,
          entityId: recordId,
          iesId,
          studentId: beneficiary.id,
          oldValue: { status: locked.record.status },
          newValue: { status: updated.status },
          reason: change.reason,
        },
        tx,
      );
      return 1;
    });
  }
}

/** A regular closure needs a final grade, so a closed sheet without one was closed by status. */
function isClosedWithoutGrades(record: TrackingRecord): boolean {
  return (
    record.status === TrackingRecordStatus.CLOSED && record.finalGrade === null
  );
}
