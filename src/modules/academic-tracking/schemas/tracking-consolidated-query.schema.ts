import { z } from 'zod';
import { TrackingRecordStatus } from '../../../common/enums/index.js';
import { academicStatusViews } from '../academic-tracking.types.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import {
  identifierSchema,
  searchSchema,
} from '../../../common/schemas/text.schema.js';

export const trackingConsolidatedQuerySchema = paginationSchema.extend({
  periodId: identifierSchema.optional(),
  iesId: identifierSchema.optional(),
  programId: identifierSchema.optional(),
  beneficiaryId: identifierSchema.optional(),
  status: z.enum(TrackingRecordStatus).optional(),
  academicStatus: z.enum(academicStatusViews).optional(),
  /** Matches beneficiary full name or document number. */
  search: searchSchema.optional(),
});
