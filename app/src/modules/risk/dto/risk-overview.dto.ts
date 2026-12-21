import type { z } from 'zod';
import type {
  alertHistoryQuerySchema,
  alertsQuerySchema,
  closeAlertSchema,
  studentRiskQuerySchema,
} from '../schemas/risk-overview.schema.js';

export type AlertsQuery = z.infer<typeof alertsQuerySchema>;
export type AlertHistoryQuery = z.infer<typeof alertHistoryQuerySchema>;
export type CloseAlertDto = z.infer<typeof closeAlertSchema>;
export type StudentRiskQuery = z.infer<typeof studentRiskQuerySchema>;
