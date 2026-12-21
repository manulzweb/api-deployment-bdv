import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { EventSubscriber } from '../../../common/ports/event-subscriber.js';
import { describeError } from '../../../common/utils/error-details.js';
import {
  ACADEMIC_PERIOD_CLOSED_EVENT,
  PERIOD_IES_CLOSED_EVENT,
  type AcademicPeriodClosedEvent,
  type PeriodIesClosedEvent,
} from '../../academic-periods/academic-periods.types.js';
import { PromotionEvaluationsService } from '../services/promotion-evaluations.service.js';

/**
 * Generates pre-execution promotion evaluations in background whenever an
 * academic period closes globally or closes for a specific IES.
 */
@Injectable()
export class PromotionEventsListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PromotionEventsListener.name);
  private readonly pendingTasks = new Set<Promise<void>>();

  constructor(
    private readonly events: EventSubscriber,
    private readonly evaluations: PromotionEvaluationsService,
  ) {}

  onModuleInit(): void {
    this.events.subscribe(ACADEMIC_PERIOD_CLOSED_EVENT, (payload) => {
      const event = payload as AcademicPeriodClosedEvent;
      this.trackTask(
        this.runSafely(event.periodId, event.userId, undefined, event.code),
      );
      return Promise.resolve();
    });

    this.events.subscribe(PERIOD_IES_CLOSED_EVENT, (payload) => {
      const event = payload as PeriodIesClosedEvent;
      this.trackTask(this.runSafely(event.periodId, event.userId, event.iesId));
      return Promise.resolve();
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.waitForPending();
  }

  /** Awaits any in-flight promotion evaluation tasks triggered by closure events. */
  async waitForPending(): Promise<void> {
    while (this.pendingTasks.size > 0) {
      await Promise.allSettled(this.pendingTasks);
    }
  }

  private trackTask(task: Promise<void>): void {
    this.pendingTasks.add(task);
    void task.finally(() => this.pendingTasks.delete(task));
  }

  private async runSafely(
    periodId: string,
    userId: string,
    iesId?: string,
    periodCode?: string,
  ): Promise<void> {
    try {
      const result = await this.evaluations.evaluateClosedPeriodForBackground(
        periodId,
        userId,
        iesId,
      );
      const scopeLabel = iesId ? `IES ${iesId}` : 'all closed IES';
      this.logger.log(
        `Evaluated ${result.evaluatedCount} beneficiaries for ${scopeLabel} in closed period ${periodCode ?? periodId}.`,
      );
    } catch (error) {
      this.logger.error(
        `Background promotion evaluation failed for period ${periodId}${iesId ? ` (IES ${iesId})` : ''}: ${describeError(error)}`,
      );
    }
  }
}
