import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../../common/decorators/index.js';
import { Role } from '../../common/enums/index.js';
import type { ConsolidatedDataStatus } from '../../common/ports/consolidated-data-status.js';
import { ReadCache, type CacheEntry } from '../../common/ports/read-cache.js';
import type { ScopeService } from '../auth/index.js';
import type { DashboardDao } from './dao/dashboard.dao.js';
import { DashboardService } from './dashboard.service.js';

/** Stores what the entry lets it store, like the Redis cache. */
class RecordingCache extends ReadCache {
  kept = 0;

  async getOrLoad<T>(entry: CacheEntry, load: () => Promise<T>): Promise<T> {
    const value = await load();
    if ((await entry.keep?.()) ?? true) this.kept += 1;
    return value;
  }

  invalidate(): Promise<void> {
    return Promise.resolve();
  }
}

const admin = {
  id: 'admin',
  role: Role.ADMIN,
  scope: { type: 'GLOBAL' },
} as AuthUser;

function setUp(missingBefore: string[], missingAfter: string[]) {
  const missingIes = vi
    .fn()
    .mockResolvedValueOnce(missingBefore)
    .mockResolvedValue(missingAfter);
  const cache = new RecordingCache();
  const service = new DashboardService(
    { aggregate: vi.fn().mockResolvedValue({}) } as unknown as DashboardDao,
    { filterFor: () => ({}) } as unknown as ScopeService,
    { missingIes } as ConsolidatedDataStatus,
    cache,
  );
  return { service, cache };
}

describe('DashboardService cache', () => {
  it.each([
    { before: [], after: [], kept: 1 },
    { before: [], after: ['ies-1'], kept: 0 },
    { before: ['ies-1'], after: [], kept: 0 },
  ])(
    'keeps the figures only if the same IES were missing: $before then $after',
    async ({ before, after, kept }) => {
      const { service, cache } = setUp(before, after);

      // The mapper needs real rows; only what is stored matters here.
      await service.analytics({}, admin).catch(() => undefined);

      expect(cache.kept).toBe(kept);
    },
  );
});
