import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { EventSubscriber } from '../../../common/ports/event-subscriber.js';
import { describeError } from '../../../common/utils/error-details.js';
import { splitIntoBatches } from '../../../common/utils/split-into-batches.js';
import {
  ACADEMIC_PERIOD_OPENED_EVENT,
  type AcademicPeriodOpenedEvent,
} from '../../academic-periods/academic-periods.types.js';
import { PeriodIesService } from '../../academic-periods/services/period-ies.service.js';
import { TrackingRecordDao } from '../dao/tracking-record.dao.js';
import { TrackingGenerationService } from '../services/tracking-generation.service.js';

const IES_BATCH_SIZE = 5;

/**
 * Generates empty tracking records in background for ACTIVE beneficiaries when
 * an academic period transitions to OPEN (`academic-period.opened`). What it
 * leaves missing, the worker creates later (`TrackingSweep`).
 */
@Injectable()
export class TrackingEventsListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TrackingEventsListener.name);
  private readonly pendingTasks = new Set<Promise<void>>();

  constructor(
    private readonly events: EventSubscriber,
    private readonly trackingDao: TrackingRecordDao,
    private readonly periodIes: PeriodIesService,
    private readonly generation: TrackingGenerationService,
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
    const target = { iesId, periodId: event.periodId };
    if (!(await this.periodIes.canWriteGrades(target))) return 0;
    return this.generation.generateForIes(target, event.userId);
  }
}
