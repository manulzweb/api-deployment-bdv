import type { z } from 'zod';
import type {
  closedSessionsResponseSchema,
  sessionPageResponseSchema,
} from '../schemas/session-response.schema.js';

export type SessionPageResponse = z.infer<typeof sessionPageResponseSchema>;
export type ClosedSessionsResponse = z.infer<
  typeof closedSessionsResponseSchema
>;
