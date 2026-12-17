import { z } from 'zod';
import type { DateWindow } from '../academic-periods.types.js';

const storedDateWindowSchema = z.strictObject({
  name: z.string().optional(),
  modelId: z.string().trim().min(1).max(100).optional(),
  iesId: z.string().trim().min(1).max(100).optional(),
  cutoffOrder: z.number().int().optional(),
  startDate: z.iso.datetime({ offset: true }),
  endDate: z.iso.datetime({ offset: true }),
});

/** Parses persisted JSON windows and restores their date values. */
export const dateWindowsSchema = z
  .array(storedDateWindowSchema)
  .transform((windows): DateWindow[] =>
    windows.map(({ startDate, endDate, ...metadata }) => ({
      ...metadata,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
    })),
  );
