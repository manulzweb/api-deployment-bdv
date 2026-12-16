import type { z } from 'zod';
import type {
  consolidatedTrackingListResponseSchema,
  trackingMutationResponseSchema,
  trackingRecordDetailResponseSchema,
} from '../schemas/tracking-record-response.schema.js';

export type TrackingRecordDetailResponseDto = z.infer<
  typeof trackingRecordDetailResponseSchema
>;
export type TrackingMutationResponseDto = z.infer<
  typeof trackingMutationResponseSchema
>;
export type ConsolidatedTrackingListResponseDto = z.infer<
  typeof consolidatedTrackingListResponseSchema
>;
