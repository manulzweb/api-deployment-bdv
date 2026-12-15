import { z } from 'zod';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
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

export const auditLogPageSchema = pageResponseSchema(auditLogResponseSchema);
