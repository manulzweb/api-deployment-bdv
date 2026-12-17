import { z } from 'zod';

const MAX_REASON_LENGTH = 500;

/** Identifier received in a route or a body. */
export const identifierSchema = z
  .string()
  .min(1)
  .max(100)
  .refine((value) => value.trim() === value, {
    message: 'Must not have surrounding whitespace.',
  });

/** Explanation stored in the audit log. */
export const reasonSchema = z.string().trim().min(1).max(MAX_REASON_LENGTH);

/** Free text used to filter lists. */
export const searchSchema = z.string().trim().min(1).max(150);
