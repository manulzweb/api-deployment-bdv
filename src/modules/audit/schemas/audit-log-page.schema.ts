import { z } from 'zod';
import { AuditAction } from '../../../generated/prisma/enums.js';

export const auditLogResponseSchema = z.strictObject({
  id: z.string(),
  userId: z.string(),
  userRole: z.string(),
  iesId: z.string().nullable(),
  action: z.enum(AuditAction),
  entity: z.string(),
  entityId: z.string(),
  studentId: z.string().nullable(),
  oldValue: z.unknown().nullable(),
  newValue: z.unknown().nullable(),
  reason: z.string().nullable(),
  sourceIp: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const auditLogPageSchema = z.strictObject({
  data: z.array(auditLogResponseSchema),
  meta: z.strictObject({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
    hasNext: z.boolean(),
    hasPrev: z.boolean(),
  }),
});
