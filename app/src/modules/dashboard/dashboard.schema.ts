import { z } from 'zod';

export const dashboardQuerySchema = z.strictObject({
  periodId: z.string().trim().min(1).optional(),
  iesId: z.string().trim().min(1).optional(),
  programId: z.string().trim().min(1).optional(),
  cohortYear: z.coerce.number().int().min(1900).max(9999).optional(),
  sex: z.enum(['FEMALE', 'MALE', 'OTHER', 'NOT_REPORTED']).optional(),
});

export const dashboardAnalyticsSchema = z.object({
  beneficiaries: z.object({
    total: z.number(),
    active: z.number(),
    byStatus: z.record(z.string(), z.number()),
  }),
  tracking: z.object({
    total: z.number(),
    closed: z.number(),
    pending: z.number(),
    completionPct: z.number(),
    normalizedGrade: z.number().nullable(),
    attendancePct: z.number().nullable(),
    passed: z.number(),
    atRisk: z.number(),
    failed: z.number(),
  }),
  risk: z.object({
    high: z.number(),
    withoutData: z.number(),
    byLevel: z.record(z.string(), z.number()),
    byDimension: z.record(z.string(), z.record(z.string(), z.number())),
  }),
  plans: z.object({
    total: z.number(),
    inProgress: z.number(),
    pendingReview: z.number(),
  }),
  byInstitution: z.array(
    z.object({
      iesId: z.string(),
      name: z.string(),
      beneficiaries: z.number(),
      highRisk: z.number(),
      riskByLevel: z.record(z.string(), z.number()),
      pendingTracking: z.number(),
    }),
  ),
  byProgram: z.array(
    z.object({
      programId: z.string(),
      name: z.string(),
      beneficiaries: z.number(),
      highRisk: z.number(),
      riskByLevel: z.record(z.string(), z.number()),
      pendingTracking: z.number(),
    }),
  ),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
export type DashboardAnalytics = z.infer<typeof dashboardAnalyticsSchema>;
