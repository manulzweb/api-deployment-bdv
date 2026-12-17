import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { EventSubscriber } from '../../../common/ports/event-subscriber.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import { describeError } from '../../../common/utils/error-details.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import {
  ACADEMIC_PERIOD_OPENED_EVENT,
  type AcademicPeriodOpenedEvent,
} from '../../academic-periods/academic-periods.types.js';
import { PeriodIesService } from '../../academic-periods/services/period-ies.service.js';
import { TRACKING_RECORD_AUDIT_ENTITY } from '../academic-tracking.types.js';
import {
  EffectiveGradingModelDao,
  pickEffectiveVersionId,
} from '../dao/effective-grading-model.dao.js';
import {
  TrackingRecordDao,
  type NewTrackingRecord,
} from '../dao/tracking-record.dao.js';

const IES_BATCH_SIZE = 5;

/**
 * Generates empty tracking records in background for ACTIVE beneficiaries when
 * an academic period transitions to OPEN (`academic-period.opened`).
 */
@Injectable()
export class TrackingEventsListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TrackingEventsListener.name);
  private readonly pendingTasks = new Set<Promise<void>>();

  constructor(
    private readonly events: EventSubscriber,
    private readonly trackingDao: TrackingRecordDao,
    private readonly effectiveModels: EffectiveGradingModelDao,
    private readonly periodIes: PeriodIesService,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  onModuleInit(): void {
    this.events.subscribe(ACADEMIC_PERIOD_OPENED_EVENT, (payload) => {
      // Not awaited: generating records across every IES must not block period opening.
      const task = this.handlePeriodOpenedSafely(
        payload as AcademicPeriodOpenedEvent,
      );
      this.pendingTasks.add(task);
      void task.finally(() => this.pendingTasks.delete(task));
      return Promise.resolve();
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.waitForPending();
  }

  /** Awaits any background batch generation triggered by period-opened events. */
  async waitForPending(): Promise<void> {
    while (this.pendingTasks.size > 0) {
      await Promise.allSettled(this.pendingTasks);
    }
  }

  async generateForPeriod(event: AcademicPeriodOpenedEvent): Promise<number> {
    const iesTargets = await this.trackingDao.findAllIesWithSchemas();
    let totalCreated = 0;

    for (const batch of splitIntoBatches(iesTargets, IES_BATCH_SIZE)) {
      const results = await Promise.allSettled(
        batch.map((ies) => this.generateForIes(ies.id, event)),
      );
      for (const [index, result] of results.entries()) {
        if (result.status === 'fulfilled') {
          totalCreated += result.value;
          continue;
        }
        const iesId = batch[index]?.id ?? 'unknown';
        this.logger.error(
          `Failed to generate tracking records for IES ${iesId} in period ${event.periodId}: ${describeError(result.reason)}`,
        );
      }
    }
    return totalCreated;
  }

  private async handlePeriodOpenedSafely(
    event: AcademicPeriodOpenedEvent,
  ): Promise<void> {
    try {
      const created = await this.generateForPeriod(event);
      this.logger.log(
        `Generated ${created} tracking records for opened period ${event.code} (${event.periodId}).`,
      );
    } catch (error) {
      this.logger.error(
        `Tracking record batch generation failed for period ${event.periodId}: ${describeError(error)}`,
      );
    }
  }

  private async generateForIes(
    iesId: string,
    event: AcademicPeriodOpenedEvent,
  ): Promise<number> {
    const isWritable = await this.periodIes.canWriteGrades({
      periodId: event.periodId,
      iesId,
    });
    if (!isWritable) return 0;

    const assignments =
      await this.effectiveModels.findEffectiveAssignmentsForIes({
        iesId,
        periodId: event.periodId,
      });
    if (assignments.length === 0) return 0;

    const beneficiaries =
      await this.trackingDao.findActiveBeneficiariesByIes(iesId);
    const records: NewTrackingRecord[] = [];
    for (const beneficiary of beneficiaries) {
      const versionId = pickEffectiveVersionId(
        assignments,
        beneficiary.programId,
      );
      if (!versionId) continue;
      records.push({
        iesId,
        beneficiaryId: beneficiary.id,
        periodId: event.periodId,
        programId: beneficiary.programId,
        semester: beneficiary.currentSemester,
        versionId,
      });
    }
    if (records.length === 0) return 0;

    return this.transactions.run(iesId, async (tx) => {
      const created = await this.trackingDao.createManyForPeriod(
        iesId,
        records,
        tx,
      );
      for (const record of created) {
        await this.audit.record(
          {
            userId: event.userId,
            action: AuditAction.CREATE,
            entity: TRACKING_RECORD_AUDIT_ENTITY,
            entityId: record.id,
            iesId,
            studentId: record.beneficiaryId,
            newValue: record,
          },
          tx,
        );
      }
      return created.length;
    });
  }
}

function splitIntoBatches<T>(items: readonly T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}
