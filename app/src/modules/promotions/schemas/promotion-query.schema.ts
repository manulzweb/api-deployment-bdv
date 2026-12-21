import { z } from 'zod';
import {
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
} from '../../../common/enums/index.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import {
  identifierSchema,
  searchSchema,
} from '../../../common/schemas/text.schema.js';

export const promotionEvaluationQuerySchema = paginationSchema.extend({
  iesId: identifierSchema.optional(),
  periodId: identifierSchema.optional(),
  programId: identifierSchema.optional(),
  beneficiaryId: identifierSchema.optional(),
  classification: z.enum(PromotionClassification).optional(),
  exceptionStatus: z.enum(PromotionExceptionStatus).optional(),
  pendingExecutionOnly: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  /** Matches beneficiary full name or document number. */
  search: searchSchema.optional(),
});

export const promotionExceptionQuerySchema = paginationSchema.extend({
  iesId: identifierSchema.optional(),
  periodId: identifierSchema.optional(),
  beneficiaryId: identifierSchema.optional(),
  status: z.enum(PromotionExceptionStatus).optional(),
  /** Matches beneficiary full name or document number. */
  search: searchSchema.optional(),
});

export const promotionQuerySchema = paginationSchema.extend({
  iesId: identifierSchema.optional(),
  periodId: identifierSchema.optional(),
  programId: identifierSchema.optional(),
  beneficiaryId: identifierSchema.optional(),
  result: z.enum(PromotionResult).optional(),
  /** Matches beneficiary full name or document number. */
  search: searchSchema.optional(),
});
