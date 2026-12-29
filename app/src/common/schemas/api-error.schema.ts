import { z } from 'zod';

/**
 * Body of every error response (4xx), as NestJS and the guards answer it.
 * `message` is a list for validation errors; the authentication guard adds
 * `errorCode`.
 */
export const apiErrorSchema = z.object({
  statusCode: z.number().int().min(400),
  message: z.union([z.string(), z.array(z.string())]),
  error: z.string().optional(),
  errorCode: z.string().optional(),
  /** Sent with IES_DATA_UNAVAILABLE. */
  iesIds: z.array(z.string()).optional(),
});
