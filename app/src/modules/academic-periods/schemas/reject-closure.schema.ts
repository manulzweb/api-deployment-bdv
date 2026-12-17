import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';

export const rejectClosureSchema = z.strictObject({ reason: reasonSchema });
