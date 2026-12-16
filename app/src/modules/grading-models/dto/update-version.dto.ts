import type { z } from 'zod';
import type { updateVersionSchema } from '../schemas/update-version.schema.js';

export type UpdateVersionDto = z.infer<typeof updateVersionSchema>;
