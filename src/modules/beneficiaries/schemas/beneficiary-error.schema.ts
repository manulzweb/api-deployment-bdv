import { z } from 'zod';

export const beneficiaryValidationErrorSchema = z.strictObject({
  message: z.array(z.string()).min(1),

  error: z.literal('Bad Request'),

  statusCode: z.literal(400),
});

export const beneficiaryNotImplementedErrorSchema = z.strictObject({
  message: z.string(),

  error: z.literal('Not Implemented'),

  statusCode: z.literal(501),
});
