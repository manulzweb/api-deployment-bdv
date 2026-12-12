import type { z } from 'zod';
import type { auditLogQuerySchema } from '../schemas/audit-log-query.schema.js';

export type AuditLogQueryDto = z.infer<typeof auditLogQuerySchema>;
