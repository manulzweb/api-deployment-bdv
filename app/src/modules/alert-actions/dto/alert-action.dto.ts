import type { z } from 'zod';
import type {
  alertActionBoardQuerySchema,
  alertActionSchema,
  alertActionsQuerySchema,
  createAlertActionSchema,
  updateAlertActionSchema,
} from '../schemas/alert-action.schema.js';

export type CreateAlertActionDto = z.infer<typeof createAlertActionSchema>;
export type UpdateAlertActionDto = z.infer<typeof updateAlertActionSchema>;
export type AlertActionsQuery = z.infer<typeof alertActionsQuerySchema>;
export type AlertActionBoardQuery = z.infer<typeof alertActionBoardQuerySchema>;
export type AlertActionResponse = z.infer<typeof alertActionSchema>;
