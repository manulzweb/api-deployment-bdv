import { z } from 'zod';

/** Decision on a PENDING evidence; a rejection must say why (F10 step 4). */
export const reviewEvidenceSchema = z
  .strictObject({
    status: z.enum(['ACCEPTED', 'REJECTED']),
    comment: z.string().trim().min(1).max(1000).optional(),
  })
  .refine(
    ({ status, comment }) => status !== 'REJECTED' || comment !== undefined,
    { message: 'A rejection requires a comment.', path: ['comment'] },
  );
