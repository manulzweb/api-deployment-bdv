import type { z } from 'zod';
import type {
  auditLogPageSchema,
  auditLogResponseSchema,
} from '../schemas/audit-log-page.schema.js';

export type AuditLogResponseDto = z.infer<typeof auditLogResponseSchema>;

export type AuditLogPageResponseDto = z.infer<typeof auditLogPageSchema>;
