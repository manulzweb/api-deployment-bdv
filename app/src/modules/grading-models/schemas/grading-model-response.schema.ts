import { z } from 'zod';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
import {
  GradingModelType,
  GradingModelVersionStatus,
} from '../../../common/enums/index.js';
import {
  gradingModelCodeSchema,
  gradingModelNameSchema,
} from './create-grading-model.schema.js';
import {
  componentInputSchema,
  promotionRuleInputSchema,
  riskRuleInputSchema,
  versionContentSchema,
} from './version-content.schema.js';

const withId = <T extends z.ZodObject>(schema: T) =>
  schema.extend({ id: z.string() });

export const gradingModelHeaderSchema = z.strictObject({
  id: z.string(),
  code: gradingModelCodeSchema,
  name: gradingModelNameSchema,
  modelType: z.enum(GradingModelType),
  active: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

const versionStatusSchema = z.enum(GradingModelVersionStatus);

const versionSummaryResponseSchema = z.strictObject({
  id: z.string(),
  version: z.int(),
  status: versionStatusSchema,
  publishedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

export const gradingModelResponseSchema = gradingModelHeaderSchema.extend({
  versions: z.array(versionSummaryResponseSchema),
});

export const gradingModelListResponseSchema = pageResponseSchema(
  gradingModelResponseSchema,
);

/** Full version: the content of the form plus the ids of its child rows. */
export const versionResponseSchema = versionContentSchema.extend({
  // Published historical scales remain readable.
  scaleMin: z.number(),
  scaleMax: z.number(),
  id: z.string(),
  model: gradingModelHeaderSchema,
  version: z.int(),
  sourceVersionId: z.string().nullable(),
  status: versionStatusSchema,
  publishedById: z.string().nullable(),
  publishedAt: z.iso.datetime().nullable(),
  components: z.array(
    withId(componentInputSchema).extend({ position: z.int() }),
  ),
  promotionRules: z.array(withId(promotionRuleInputSchema)),
  riskRules: z.array(withId(riskRuleInputSchema)),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const assignmentResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  programId: z.string().nullable(),
  versionId: z.string(),
  fromPeriodId: z.string(),
  toPeriodId: z.string().nullable(),
  reason: z.string().nullable(),
  registeredById: z.string(),
  registeredAt: z.iso.datetime(),
});

export const assignmentListResponseSchema = pageResponseSchema(
  assignmentResponseSchema,
);
