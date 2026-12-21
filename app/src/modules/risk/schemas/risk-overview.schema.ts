import { z } from 'zod';
import {
  FollowUpStatus,
  RiskDimension,
  RiskLevel,
  RiskTrend,
} from '../../../common/enums/index.js';
import {
  identifierSchema,
  reasonSchema,
} from '../../../common/schemas/text.schema.js';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';

export const alertsQuerySchema = paginationSchema.extend({
  iesId: identifierSchema.optional(),
  status: z.enum(FollowUpStatus).default(FollowUpStatus.OPEN),
});

export const closeAlertSchema = z.strictObject({ reason: reasonSchema });

export const alertSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  iesName: z.string(),
  beneficiaryId: z.string(),
  studentName: z.string(),
  alertType: z.string(),
  reason: z.string(),
  status: z.enum(FollowUpStatus),
  createdAt: z.iso.datetime(),
  closedAt: z.iso.datetime().nullable(),
  closingReason: z.string().nullable(),
});
export const alertPageSchema = pageResponseSchema(alertSchema);

export const alertHistoryQuerySchema = paginationSchema;
export const alertHistoryPageSchema = pageResponseSchema(
  z.strictObject({
    id: z.string(),
    riskAssessmentId: z.string().nullable(),
    level: z.string().nullable(),
    reason: z.string(),
    createdAt: z.iso.datetime(),
  }),
);

export const studentRiskQuerySchema = paginationSchema.extend({
  iesId: identifierSchema.optional(),
  programId: identifierSchema.optional(),
  periodId: identifierSchema.optional(),
  level: z.enum(RiskLevel).optional(),
});

const studentRiskSchema = z.strictObject({
  beneficiaryId: z.string(),
  studentName: z.string(),
  iesId: z.string(),
  iesName: z.string(),
  programId: z.string(),
  currentSemester: z.number().int(),
  level: z.enum(RiskLevel),
  trend: z.enum(RiskTrend).nullable(),
  /** Level of each dimension that has been assessed. */
  dimensions: z.partialRecord(z.enum(RiskDimension), z.enum(RiskLevel)),
});
export const studentRiskPageSchema = pageResponseSchema(studentRiskSchema);
