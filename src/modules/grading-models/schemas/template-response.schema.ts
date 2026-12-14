import { z } from 'zod';
import { createGradingModelSchema } from './create-grading-model.schema.js';

/** A suggested starting point: `body` is a valid `POST /grading-models` body. */
export const templateResponseSchema = z.strictObject({
  key: z.string().meta({ example: 'M1' }),
  title: z.string(),
  description: z.string(),
  body: createGradingModelSchema,
});

export const templateListResponseSchema = z.array(templateResponseSchema);
