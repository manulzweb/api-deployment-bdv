import type { z } from 'zod';
import type {
  explanationQuery,
  riskHistoryQuery,
  configureRiskSchema,
  recalculateSchema,
} from '../schemas/risk-api.schema.js';

export type RiskHistoryQuery = z.infer<typeof riskHistoryQuery>;
export type ConfigureRiskDto = z.infer<typeof configureRiskSchema>;
export type RecalculateDto = z.infer<typeof recalculateSchema>;
export type ExplanationQuery = z.infer<typeof explanationQuery>;
