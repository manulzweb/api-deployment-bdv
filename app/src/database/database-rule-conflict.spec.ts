import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { conflictOnDatabaseRule } from './database-rule-conflict.js';

const driverError = (code: string, originalCode: string, message: string) =>
  new Prisma.PrismaClientKnownRequestError('Database error', {
    code,
    clientVersion: 'test',
    meta: {
      driverAdapterError: {
        cause: { kind: 'postgres', originalCode, originalMessage: message },
      },
    },
  });

describe('conflictOnDatabaseRule', () => {
  it('turns a RAISE EXCEPTION of a trigger (P0001) into a 409 with its message', async () => {
    const write = Promise.reject(
      driverError('P2039', 'P0001', 'The tracking record is closed'),
    );

    await expect(conflictOnDatabaseRule(write)).rejects.toEqual(
      new ConflictException('The tracking record is closed'),
    );
  });

  it('turns a CHECK violation (23514) into a 409', async () => {
    const write = Promise.reject(
      driverError('P2010', '23514', 'violates check constraint'),
    );

    await expect(conflictOnDatabaseRule(write)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('lets any other error through unchanged', async () => {
    const error = driverError('P2039', '57014', 'canceling statement');

    await expect(conflictOnDatabaseRule(Promise.reject(error))).rejects.toBe(
      error,
    );
  });

  it('returns the written value', async () => {
    await expect(
      conflictOnDatabaseRule(Promise.resolve({ id: '1' })),
    ).resolves.toEqual({ id: '1' });
  });
});
