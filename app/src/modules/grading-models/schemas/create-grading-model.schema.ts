import { z } from 'zod';
import { GradingModelType } from '../../../common/enums/index.js';
import { versionContentSchema } from './version-content.schema.js';

export const gradingModelCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .regex(/^[A-Za-z0-9_-]+$/, {
    message: 'Use letters, digits, "_" or "-" only.',
  })
  .meta({ example: 'CUTOFFS_3_WEIGHTED' });

export const gradingModelNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .meta({ example: '3 weighted cutoffs' });

/** A new model with the content of its version 1 (a DRAFT). */
export const createGradingModelSchema = versionContentSchema.extend({
  code: gradingModelCodeSchema,
  name: gradingModelNameSchema,
  modelType: z.enum(GradingModelType),
});
