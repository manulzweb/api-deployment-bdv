import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabasePool } from './database-pool.js';
import type { PrismaService } from './prisma.service.js';
import {
  IesSchemaNotFoundError,
  TenantPrismaService,
} from './tenant-prisma.service.js';

const SCHEMAS: Record<string, string | null> = {
  'ies-north': 'ies_north',
  'ies-south': 'ies_south',
  'ies-draft': null,
  'ies-corrupt': 'public; DROP TABLE x',
};

describe('TenantPrismaService', () => {
  const findIes = vi.fn();
  const findIndexEntry = vi.fn();
  const queryRaw = vi.fn();
  let pool: DatabasePool;
  let service: TenantPrismaService;

  beforeEach(() => {
    findIes.mockReset().mockImplementation(({ where }) => {
      const id = where.id as string;
      return Promise.resolve(
        id in SCHEMAS ? { schemaName: SCHEMAS[id] } : null,
      );
    });
    findIndexEntry.mockReset();
    queryRaw.mockReset().mockResolvedValue([{ found: true }]);
    const prisma = {
      $queryRaw: queryRaw,
      ies: { findUnique: findIes },
      beneficiaryIndex: { findUnique: findIndexEntry },
    } as unknown as PrismaService;
    // pg opens no connection until the first query.
    pool = new DatabasePool(
      new ConfigService({ DATABASE_URL: 'postgres://u:p@localhost:1/db' }),
    );
    service = new TenantPrismaService(prisma, pool);
  });

  afterEach(async () => {
    await service.onModuleDestroy();
    await pool.onApplicationShutdown();
  });

  it('keeps one client per schema', async () => {
    const [first, again] = await Promise.all([
      service.forIes('ies-north'),
      service.forIes('ies-north'),
    ]);
    const other = await service.forIes('ies-south');

    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });

  it('reads the schema from public.ies by IES id', async () => {
    await service.forIes('ies-north');

    expect(findIes).toHaveBeenCalledWith({
      where: { id: 'ies-north' },
      select: { schemaName: true },
    });
  });

  it('rejects an IES that does not exist', async () => {
    await expect(service.forIes('ies-missing')).rejects.toThrow(
      new IesSchemaNotFoundError('ies-missing', 'does not exist'),
    );
  });

  it('rejects an IES whose schema has not been created', async () => {
    const error = await service.forIes('ies-draft').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(IesSchemaNotFoundError);
    expect(error).toMatchObject({
      iesId: 'ies-draft',
      message: 'IES ies-draft has no schema yet.',
    });
  });

  it('rejects an IES whose schema the migration job has not created', async () => {
    queryRaw.mockResolvedValueOnce([{ found: false }]);

    await expect(service.forIes('ies-north')).rejects.toThrow(
      new IesSchemaNotFoundError('ies-north', 'has no schema yet'),
    );
  });

  it('rejects an IES whose first migration is still running', async () => {
    queryRaw
      .mockResolvedValueOnce([{ found: true }])
      .mockResolvedValueOnce([{ found: false }]);

    await expect(service.forIes('ies-north')).rejects.toThrow(
      new IesSchemaNotFoundError('ies-north', 'has no schema yet'),
    );
  });

  it('checks that a schema is migrated only before its first client', async () => {
    await service.forIes('ies-north');
    await service.forIes('ies-north');

    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('rejects a schema name outside the tenant pattern', async () => {
    await expect(service.forIes('ies-corrupt')).rejects.toThrow(
      'IES ies-corrupt has an invalid schema name.',
    );
  });

  it('resolves the IES of a beneficiary through the beneficiary index', async () => {
    findIndexEntry.mockResolvedValueOnce({ iesId: 'ies-north' });

    await expect(service.findIesIdOfBeneficiary('ben-1')).resolves.toBe(
      'ies-north',
    );
    expect(findIndexEntry).toHaveBeenCalledWith({
      where: { beneficiaryId: 'ben-1' },
      select: { iesId: true },
    });
  });

  it('returns null for a beneficiary that is not indexed', async () => {
    findIndexEntry.mockResolvedValueOnce(null);

    await expect(service.findIesIdOfBeneficiary('ben-x')).resolves.toBeNull();
  });

  it('disconnects every cached client on shutdown', async () => {
    const north = await service.forIes('ies-north');
    const south = await service.forIes('ies-south');
    const disconnects = [north, south].map((client) =>
      vi.spyOn(client, '$disconnect'),
    );

    await service.onModuleDestroy();

    for (const disconnect of disconnects) expect(disconnect).toHaveBeenCalled();
  });
});
