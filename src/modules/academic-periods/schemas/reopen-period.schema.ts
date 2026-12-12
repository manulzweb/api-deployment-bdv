import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';

export const reopenPeriodSchema = z.strictObject({ reason: reasonSchema });
