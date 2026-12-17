import { z } from 'zod';
import { AuditAction } from '../../../generated/prisma/enums.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';

export const auditLogQuerySchema = paginationSchema
  .extend({
    userId: z.string().min(1).max(100).optional(),
    iesId: z.string().min(1).max(100).optional(),
    action: z.enum(AuditAction).optional(),
    entity: z.string().trim().min(1).max(80).optional(),
    entityId: z.string().trim().min(1).max(120).optional(),
    studentId: z.string().min(1).max(100).optional(),
    dateFrom: z.iso.datetime({ offset: true }).pipe(z.coerce.date()).optional(),
    dateTo: z.iso.datetime({ offset: true }).pipe(z.coerce.date()).optional(),
  })
  .refine(
    ({ dateFrom, dateTo }) => !dateFrom || !dateTo || dateFrom <= dateTo,
    {
      message: 'dateFrom cannot be after dateTo.',
      path: ['dateFrom'],
    },
  );
