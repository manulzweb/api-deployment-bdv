import type { z } from 'zod';
import type { recoveryResponseSchema } from '../schemas/recovery-response.schema.js';

export type RecoveryResponse = z.infer<typeof recoveryResponseSchema>;
