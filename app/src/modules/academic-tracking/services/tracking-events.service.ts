import { Injectable } from '@nestjs/common';
import type { TrackingRecordStatus } from '../../../common/enums/index.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import {
  TRACKING_RECORD_STATUS_CHANGED_EVENT,
  TRACKING_RECORD_UPDATED_EVENT,
  type TrackingRecord,
  type TrackingRecordStatusChangedEvent,
  type TrackingRecordUpdatedEvent,
} from '../academic-tracking.types.js';

/** Announces to other modules what changed in a tracking record. */
@Injectable()
export class TrackingEvents {
  constructor(private readonly events: EventPublisher) {}

  async updated(record: TrackingRecord, userId: string): Promise<void> {
    const payload: TrackingRecordUpdatedEvent = {
      trackingRecordId: record.id,
      iesId: record.iesId,
      beneficiaryId: record.beneficiaryId,
      periodId: record.periodId,
      estimatedGrade: record.estimatedGrade,
      finalGrade: record.finalGrade,
      normalizedGrade: record.normalizedGrade,
      academicStatus: record.academicStatus,
      userId,
    };
    await this.events.publish(TRACKING_RECORD_UPDATED_EVENT, payload);
  }

  async statusChanged(
    record: TrackingRecord,
    change: {
      previousStatus: TrackingRecordStatus;
      reason: string | null;
      userId: string;
    },
  ): Promise<void> {
    const payload: TrackingRecordStatusChangedEvent = {
      trackingRecordId: record.id,
      iesId: record.iesId,
      beneficiaryId: record.beneficiaryId,
      periodId: record.periodId,
      previousStatus: change.previousStatus,
      newStatus: record.status,
      reason: change.reason,
      userId: change.userId,
    };
    await this.events.publish(TRACKING_RECORD_STATUS_CHANGED_EVENT, payload);
  }
}
