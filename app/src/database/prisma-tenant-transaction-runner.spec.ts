import { describe, expect, it, vi } from 'vitest';
import { PrismaTenantTransactionRunner } from './prisma-tenant-transaction-runner.js';
import {
  IesSchemaNotFoundError,
  type TenantPrismaService,
} from './tenant-prisma.service.js';

describe('PrismaTenantTransactionRunner', () => {
  const tx = { handle: 'tenant-tx' };
  const $transaction = vi.fn((work: (handle: typeof tx) => Promise<unknown>) =>
    work(tx),
  );
  const forIes = vi.fn();
  const runner = new PrismaTenantTransactionRunner({
    forIes,
  } as unknown as TenantPrismaService);

  it('runs the work in a transaction of the IES client', async () => {
    forIes.mockResolvedValueOnce({ $transaction });

    const result = await runner.run('ies-north', (handle) =>
      Promise.resolve({ handle }),
    );

    expect(forIes).toHaveBeenCalledWith('ies-north');
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ handle: tx });
  });

  it('does not run the work when the IES has no schema', async () => {
    const work = vi.fn();
    forIes.mockRejectedValueOnce(
      new IesSchemaNotFoundError('ies-draft', 'has no schema yet'),
    );

    await expect(runner.run('ies-draft', work)).rejects.toBeInstanceOf(
      IesSchemaNotFoundError,
    );
    expect(work).not.toHaveBeenCalled();
  });
});
