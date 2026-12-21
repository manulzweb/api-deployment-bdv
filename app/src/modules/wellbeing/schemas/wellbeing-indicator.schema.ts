import { z } from 'zod';
import {
  WellbeingCorrectionReason,
  WellbeingDimension,
  WellbeingLevel,
  WellbeingScale,
} from '../../../common/enums/index.js';
import {
  dateInputSchema,
  endOfDayInputSchema,
} from '../../../common/schemas/date.schema.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import {
  NUMERIC_SCALE_MAX,
  NUMERIC_SCALE_MIN,
  WELLBEING_INDICATOR_KEYS,
  WELLBEING_NOTES_MAX_LENGTH,
  belongsToDimension,
  hasControlCharacters,
  isValueOfScale,
} from '../rules/wellbeing-catalog.js';

/** A level (LOW, MEDIUM, HIGH) or an integer from 1 to 5; never a text number. */
const ratingValueSchema = z
  .union([
    z.enum(WellbeingLevel),
    z.int().min(NUMERIC_SCALE_MIN).max(NUMERIC_SCALE_MAX),
  ])
  .describe(
    'LOW, MEDIUM or HIGH on the LEVEL scale; an integer from 1 to 5 on the NUMERIC scale.',
  );

const notesSchema = z
  .string()
  .trim()
  .min(1)
  .max(WELLBEING_NOTES_MAX_LENGTH)
  .refine((text) => !hasControlCharacters(text), {
    message: 'Must not contain control characters.',
  });

const VALUE_OUT_OF_SCALE =
  'The value does not belong to the scale: LEVEL takes LOW, MEDIUM or HIGH and NUMERIC an integer from 1 to 5.';

export const registerWellbeingIndicatorSchema = z
  .strictObject({
    dimension: z.enum(WellbeingDimension),
    indicator: z.enum(WELLBEING_INDICATOR_KEYS),
    scale: z.enum(WellbeingScale),
    value: ratingValueSchema,
    notes: notesSchema.nullable().optional(),
  })
  .superRefine((input, ctx) => {
    if (!belongsToDimension(input.indicator, input.dimension)) {
      ctx.addIssue({
        code: 'custom',
        path: ['indicator'],
        message: `Indicator ${input.indicator} does not belong to dimension ${input.dimension}.`,
      });
    }
    if (!isValueOfScale(input.scale, input.value)) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: VALUE_OUT_OF_SCALE,
      });
    }
  });

/**
 * Correction of a registered value. `scale` and `value` travel together;
 * `notes: null` removes the observation. At least one of them is required.
 */
export const correctWellbeingIndicatorSchema = z
  .strictObject({
    scale: z.enum(WellbeingScale).optional(),
    value: ratingValueSchema.optional(),
    notes: notesSchema.nullable().optional(),
    reason: z
      .enum(WellbeingCorrectionReason)
      .optional()
      .describe(
        'Code of the correction kept in the audit log. Free text is not accepted: it could hold health details.',
      ),
  })
  .superRefine((input, ctx) => {
    if ((input.scale === undefined) !== (input.value === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: [input.scale === undefined ? 'scale' : 'value'],
        message: 'Send scale and value together.',
      });
      return;
    }
    if (input.scale === undefined && input.notes === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: 'Send a new value (scale and value) or new notes.',
      });
      return;
    }
    if (
      input.scale !== undefined &&
      input.value !== undefined &&
      !isValueOfScale(input.scale, input.value)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: VALUE_OUT_OF_SCALE,
      });
    }
  });

export const wellbeingRecordQuerySchema = paginationSchema;

export const wellbeingHistoryQuerySchema = paginationSchema
  .extend({
    periodId: identifierSchema.optional(),
    dimension: z.enum(WellbeingDimension).optional(),
    indicator: z.enum(WELLBEING_INDICATOR_KEYS).optional(),
    /** Registered on or after this date (start of day in America/Bogota). */
    from: dateInputSchema.optional(),
    /** Registered on or before this date (end of day in America/Bogota). */
    to: endOfDayInputSchema.optional(),
  })
  .refine(
    (query) =>
      query.from === undefined ||
      query.to === undefined ||
      query.from <= query.to,
    { path: ['to'], message: 'Must not be before from.' },
  );
