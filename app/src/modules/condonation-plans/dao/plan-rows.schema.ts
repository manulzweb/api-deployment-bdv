import { z } from 'zod';
import {
  CondonationPlanStatus,
  DurationUnit,
  TrafficLight,
} from '../../../common/enums/index.js';

/**
 * A row of `public.v_condonation_plans` as the list query selects it: the
 * numeric columns cast to float8 and the DATE columns to text. Parsing it
 * avoids trusting raw-query results with a cast.
 */
export const planViewRowSchema = z.object({
  id: z.string().min(1),
  ies_id: z.string().min(1),
  beneficiary_id: z.string(),
  period_id: z.string(),
  modality: z.string(),
  year: z.number().int(),
  description: z.string().nullable(),
  duration_value: z.number(),
  // The view casts USER-DEFINED columns to text.
  duration_unit: z.enum(DurationUnit),
  intensity_hours: z.number().nullable(),
  start_date: z.iso.date(),
  end_date: z.iso.date(),
  status: z.enum(CondonationPlanStatus),
  review_notes: z.string().nullable(),
  version: z.number().int(),
  rejection_count: z.number().int(),
  traffic_light: z.enum(TrafficLight).nullable(),
  created_by_id: z.string(),
  approved_by_id: z.string().nullable(),
  approved_at: z.date().nullable(),
  created_at: z.date(),
  updated_at: z.date(),
});

export type PlanViewRow = z.infer<typeof planViewRowSchema>;

/** Content stored in `condonation_plan_versions.content` since HU-15. */
const snapshotShape = z.object({
  periodId: z.string(),
  modality: z.string(),
  year: z.number().int(),
  observations: z.string().nullable(),
  durationValue: z.number(),
  durationUnit: z.enum(DurationUnit),
  intensityHours: z.number(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  activities: z.array(
    z.object({
      catalogItemId: z.string(),
      description: z.string().nullable(),
      committedHours: z.number(),
    }),
  ),
});

/** Versions stored before the rename keep the text under `description`. */
export const planSnapshotSchema = z.preprocess((content) => {
  if (typeof content !== 'object' || content === null) return content;
  return 'observations' in content || !('description' in content)
    ? content
    : { ...content, observations: content.description };
}, snapshotShape);
