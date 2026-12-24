import { z } from 'zod';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';

const sessionResponseSchema = z.strictObject({
  id: z.string(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  /** The session this request was made with. */
  current: z.boolean(),
});

export const sessionPageResponseSchema = pageResponseSchema(
  sessionResponseSchema,
);

export const closedSessionsResponseSchema = z.strictObject({
  closedCount: z.number().int().min(0),
});
