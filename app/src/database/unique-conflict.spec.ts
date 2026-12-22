import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { conflictOnDuplicate } from './unique-conflict.js';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('Database error', {
    code,
    clientVersion: 'test',
  });

describe('conflictOnDuplicate', () => {
  it('turns a unique-index violation into a 409 with the given message', async () => {
    const write = Promise.reject(prismaError('P2002'));

    await expect(conflictOnDuplicate(write, 'Already exists.')).rejects.toEqual(
      new ConflictException('Already exists.'),
    );
  });

  it('lets any other error through unchanged', async () => {
    const error = prismaError('P2025');

    await expect(
      conflictOnDuplicate(Promise.reject(error), 'Already exists.'),
    ).rejects.toBe(error);
  });

  it('returns the written value', async () => {
    await expect(
      conflictOnDuplicate(Promise.resolve({ id: '1' }), 'Already exists.'),
    ).resolves.toEqual({ id: '1' });
  });
});
