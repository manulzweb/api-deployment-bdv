import type { z } from 'zod';
import type { createAssignmentSchema } from '../schemas/create-assignment.schema.js';

export type CreateAssignmentDto = z.infer<typeof createAssignmentSchema>;
