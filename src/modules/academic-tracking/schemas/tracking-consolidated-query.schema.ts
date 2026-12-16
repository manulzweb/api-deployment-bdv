import { z } from 'zod';
import {
  AcademicStatus,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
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
  academicStatus: z.enum(AcademicStatus).optional(),
  /** Matches beneficiary full name or document number. */
  search: searchSchema.optional(),
});
