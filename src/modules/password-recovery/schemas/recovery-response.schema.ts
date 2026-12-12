import { z } from 'zod';

export const recoveryResponseSchema = z.strictObject({ message: z.string() });
