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

/**
 * Standard NestJS error body with a single `message` string, as answered by
 * the bulk import when it rejects the whole file (400) and by multer (413).
 */
export const httpErrorSchema = z.strictObject({
  message: z.string(),
  error: z.string(),
  statusCode: z.number().int(),
});

/** Body of the authentication guard (401), as observed in the e2e tests. */
export const unauthorizedErrorSchema = z.strictObject({
  message: z.string(),
  statusCode: z.literal(401),
  errorCode: z.string(),
});

/** Body of the permission guard (403), as observed in the e2e tests. */
export const forbiddenErrorSchema = z.strictObject({
  message: z.string(),
  statusCode: z.literal(403),
});
