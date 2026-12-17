import { ConflictException } from '@nestjs/common';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';

/**
 * PostgreSQL codes of a rule the database enforces on the data: P0001 is a
 * `RAISE EXCEPTION` in a trigger (a closed period, a closed record, a grade
 * out of scale) and 23514 a CHECK constraint.
 */
const DATABASE_RULE_CODES = ['P0001', '23514'] as const;

const databaseRuleSchema = z.object({
  driverAdapterError: z.object({
    cause: z.object({
      originalCode: z.enum(DATABASE_RULE_CODES),
      originalMessage: z.string().optional(),
    }),
  }),
});

/**
 * Turns a write the database refuses by one of its rules into a 409 with the
 * message of the rule, instead of a 500. The services check these rules first;
 * this covers what reaches the database anyway (a direct change, a race).
 */
export async function conflictOnDatabaseRule<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const rule = databaseRuleSchema.safeParse(error.meta);
      if (rule.success) {
        throw new ConflictException(
          rule.data.driverAdapterError.cause.originalMessage ??
            'The database rejected the change.',
        );
      }
    }
    throw error;
  }
}
