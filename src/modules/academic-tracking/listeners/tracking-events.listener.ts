import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { EventSubscriber } from '../../../common/ports/event-subscriber.js';
import { describeError } from '../../../common/utils/error-details.js';
import {
  ACADEMIC_PERIOD_OPENED_EVENT,
  type AcademicPeriodOpenedEvent,
} from '../../academic-periods/academic-periods.types.js';
import { EffectiveGradingModelDao } from '../dao/effective-grading-model.dao.js';
import {
  TrackingRecordDao,
  type NewTrackingRecord,
} from '../dao/tracking-record.dao.js';

/**
 * Generates empty tracking records in batch for ACTIVE beneficiaries when
 * an academic period transitions to OPEN (`academic-period.opened`).
 */
@Injectable()
export class TrackingEventsListener implements OnModuleInit {
  private readonly logger = new Logger(TrackingEventsListener.name);

  constructor(
    private readonly events: EventSubscriber,
    private readonly trackingDao: TrackingRecordDao,
    private readonly effectiveModels: EffectiveGradingModelDao,
  ) {}

  onModuleInit(): void {
    this.events.subscribe(ACADEMIC_PERIOD_OPENED_EVENT, (payload) => {
      return this.handlePeriodOpenedSafely(
        payload as AcademicPeriodOpenedEvent,
      );
    });
  }

  async generateForPeriod(event: AcademicPeriodOpenedEvent): Promise<number> {
    const iesTargets = await this.trackingDao.findAllIesWithSchemas();
    let totalCreated = 0;

    for (const ies of iesTargets) {
      try {
        totalCreated += await this.generateForIes(ies.id, event.periodId);
      } catch (error) {
        this.logger.error(
          `Failed to generate tracking records for IES ${ies.id} in period ${event.periodId}: ${describeError(error)}`,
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
    periodId: string,
  ): Promise<number> {
    const assignments =
      await this.effectiveModels.findEffectiveAssignmentsForIes({
        iesId,
        periodId,
      });
    if (assignments.length === 0) return 0;

    const versionByProgram = new Map(
      assignments.map((item) => [item.programId, item.versionId]),
    );
    const defaultVersionId = versionByProgram.get(null);
    const beneficiaries =
      await this.trackingDao.findActiveBeneficiariesByIes(iesId);

    const records: NewTrackingRecord[] = [];
    for (const beneficiary of beneficiaries) {
      const versionId =
        versionByProgram.get(beneficiary.programId) ?? defaultVersionId;
      if (!versionId) continue;

      records.push({
        iesId,
        beneficiaryId: beneficiary.id,
        periodId,
        programId: beneficiary.programId,
        semester: beneficiary.currentSemester,
        versionId,
      });
    }

    return this.trackingDao.createManyForPeriod(iesId, records);
  }
}
