import { z } from 'zod';
import { NIT_PATTERN } from '../../../common/utils/ies-storage-folder.js';

const contactDataSchema = z.strictObject({
  contactName: z.string().trim().min(1).max(150).optional(),
  email: z.email().optional(),
  phone: z.string().trim().min(1).max(30).optional(),
  address: z.string().trim().min(1).max(200).optional(),
  website: z.url().optional(),
});

export const createIesSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .meta({ example: 'Universidad del Atlántico' }),
  taxId: z
    .string()
    .overwrite((value) => value.replaceAll(/\s+/g, ''))
    .min(1)
    .max(30)
    // The NIT names the storage folder of the IES.
    .regex(
      NIT_PATTERN,
      'The tax id may only use letters, digits, dots and hyphens.',
    )
    .refine((value) => !value.includes('..'), 'The tax id cannot contain "..".')
    .meta({ example: '890102257-3' }),
  contactInfo: contactDataSchema.nullable().optional(),
  delegatesGradingModel: z.boolean().optional(),
});
