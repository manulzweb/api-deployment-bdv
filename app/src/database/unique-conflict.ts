import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

/**
 * Turns a unique-index violation (Prisma P2002) into a 409. The services check
 * uniqueness first; this covers two requests that pass that check at once.
 */
export async function conflictOnDuplicate<T>(
  write: Promise<T>,
  message: string,
): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(message);
    }
    throw error;
  }
}

/** Whether a write broke a unique index, through Prisma or in raw SQL. */
export function isUniqueViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2002';
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}
