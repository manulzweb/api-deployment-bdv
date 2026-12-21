import { z } from 'zod';
import {
  CondonationPlanStatus,
  DurationUnit,
  EvidenceStatus,
  TrafficLight,
} from '../../../common/enums/index.js';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';

/** Executed hours against committed hours (F9 step 7). */
export const planProgressSchema = z.strictObject({
  completedHours: z.number().min(0),
  totalIntensityHours: z.number().min(0),
  completionPercentage: z.number().min(0),
});

const planActivityResponseSchema = z.strictObject({
  id: z.string().min(1),
  catalogItemId: z.string().min(1),
  description: z.string().nullable(),
  committedHours: z.number().positive(),
});

/** A plan as lists show it. */
export const planSummaryResponseSchema = z.strictObject({
  id: z.string().min(1),
  iesId: z.string().min(1),
  beneficiaryId: z.string().min(1),
  periodId: z.string().min(1),
  modality: z.string(),
  year: z.number().int(),
  objectives: z.string(),
  description: z.string().nullable(),
  durationValue: z.number().positive(),
  durationUnit: z.enum(DurationUnit),
  intensityHours: z.number().nullable(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  status: z.enum(CondonationPlanStatus),
  /** True outside DRAFT and REJECTED: the general data cannot be edited. */
  isLocked: z.boolean(),
  reviewNotes: z.string().nullable(),
  version: z.number().int().min(1),
  rejectionCount: z.number().int().min(0),
  trafficLight: z.enum(TrafficLight).nullable(),
  createdById: z.string().min(1),
  approvedById: z.string().nullable(),
  approvedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** Evidences linked to the plan by review status (read only; HU-16 uploads them). */
const evidenceCountsSchema = z.strictObject({
  [EvidenceStatus.PENDING]: z.number().int().min(0),
  [EvidenceStatus.ACCEPTED]: z.number().int().min(0),
  [EvidenceStatus.REJECTED]: z.number().int().min(0),
});

/** A plan with its activities, its consolidated hours and its evidence count. */
export const planDetailResponseSchema = planSummaryResponseSchema.extend({
  activities: z.array(planActivityResponseSchema),
  progress: planProgressSchema,
  evidenceCounts: evidenceCountsSchema,
});

export const planListResponseSchema = pageResponseSchema(
  planSummaryResponseSchema,
);
