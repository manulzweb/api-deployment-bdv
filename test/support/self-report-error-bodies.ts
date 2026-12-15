import { z } from 'zod';

/**
 * Exact error bodies the self-report routes send, so e2e notices any extra
 * field (Swagger documents them all as the shared `ApiError`):
 * - 400 from the validation pipe or the answer rules: `message` is a list.
 * - 401 from the authentication guard and 403 from the authorization guard.
 * - 404, 409 and 501 from the NestJS HTTP exceptions.
 */
export const validationErrorSchema = z.strictObject({
  message: z.array(z.string()).min(1),
  error: z.literal('Bad Request'),
  statusCode: z.literal(400),
});

export const unauthorizedErrorSchema = z.strictObject({
  message: z.string(),
  statusCode: z.literal(401),
  errorCode: z.string(),
});

export const forbiddenErrorSchema = z.strictObject({
  message: z.string(),
  statusCode: z.literal(403),
});

/** `ScopeService` and a missing id send no `error`; a missing student record does. */
export const notFoundErrorSchema = z.strictObject({
  message: z.string(),
  error: z.literal('Not Found').optional(),
  statusCode: z.literal(404),
});

export const conflictErrorSchema = z.strictObject({
  message: z.string(),
  error: z.literal('Conflict'),
  statusCode: z.literal(409),
});

export const notImplementedErrorSchema = z.strictObject({
  message: z.string(),
  error: z.literal('Not Implemented'),
  statusCode: z.literal(501),
});
