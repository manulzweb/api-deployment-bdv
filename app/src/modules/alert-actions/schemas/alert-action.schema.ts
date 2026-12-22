import { z } from 'zod';
import { FollowUpStatus } from '../../../common/enums/index.js';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../../common/schemas/text.schema.js';

const MAX_DESCRIPTION_LENGTH = 1000;
const description = z.string().trim().min(1).max(MAX_DESCRIPTION_LENGTH);

export const createAlertActionSchema = z.strictObject({
  description,
  assigneeId: identifierSchema.optional(),
  dueDate: z.iso.date().optional(),
});

export const updateAlertActionSchema = z
  .strictObject({
    description: description.optional(),
    assigneeId: identifierSchema.nullable().optional(),
    dueDate: z.iso.date().nullable().optional(),
    status: z.enum(FollowUpStatus).optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, {
    message: 'Send at least one field to change.',
  });

export const alertActionsQuerySchema = paginationSchema;

export const alertActionBoardQuerySchema = paginationSchema.extend({
  iesId: identifierSchema.optional(),
  status: z.enum(FollowUpStatus).default(FollowUpStatus.OPEN),
  /** "true" keeps only the actions past their due date. */
  overdue: z.enum(['true', 'false']).default('false'),
});

export const alertActionSchema = z.strictObject({
  id: z.string(),
  alertId: z.string(),
  iesId: z.string(),
  beneficiaryId: z.string(),
  studentName: z.string(),
  alertType: z.string(),
  description: z.string(),
  assigneeId: z.string().nullable(),
  dueDate: z.iso.date().nullable(),
  status: z.enum(FollowUpStatus),
  overdue: z.boolean(),
  createdById: z.string(),
  completedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const alertActionPageSchema = pageResponseSchema(alertActionSchema);
