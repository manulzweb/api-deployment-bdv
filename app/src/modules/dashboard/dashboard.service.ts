import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import { ConsolidatedDataStatus } from '../../common/ports/consolidated-data-status.js';
import { ReadCache } from '../../common/ports/read-cache.js';
import { PassThroughReadCache } from '../../common/utils/pass-through-caches.js';
import { ScopeService } from '../auth/index.js';
import { DashboardDao } from './dao/dashboard.dao.js';
import type { DashboardAnalytics, DashboardQuery } from './dashboard.schema.js';
import type { DashboardFilter } from './dashboard.types.js';
import { toDashboardAnalytics } from './mapper/dashboard.mapper.js';

/** Answers the figures of the dashboard within the scope of the user. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly dashboard: DashboardDao,
    private readonly scope: ScopeService,
    private readonly dataStatus: ConsolidatedDataStatus,
    @Optional()
    private readonly cache: ReadCache = new PassThroughReadCache(),
  ) {}

  async analytics(
    query: DashboardQuery,
    user: AuthUser,
  ): Promise<DashboardAnalytics> {
    const { iesId, studentId } = await this.resolveScope(query, user);
    const missing = await this.dataStatus.missingIes({ fresh: true });
    const rows = await this.cache.getOrLoad(
      {
        namespace: 'dashboard',
        // The scope is part of the key: no user can read another's figures.
        // So are the IES left out: figures without them are not reused later.
        key: JSON.stringify([
          user.id,
          user.role,
          iesId,
          studentId,
          query,
          missing,
        ]),
        ttlSeconds: 60,
        // An IES may leave or return while the figures are being counted.
        keep: async () => {
          const now = await this.dataStatus.missingIes({ fresh: true });
          return JSON.stringify(now) === JSON.stringify(missing);
        },
      },
      () => this.dashboard.aggregate({ ...query, iesId, studentId }),
    );
    return toDashboardAnalytics(rows, {
      forStudent: user.scope.type === 'STUDENT',
    });
  }

  /** Narrows the query to what the user may see; outside it answers 404. */
  private async resolveScope(
    query: DashboardQuery,
    user: AuthUser,
  ): Promise<Pick<DashboardFilter, 'iesId' | 'studentId'>> {
    const { iesId: ownIesId, studentId } = this.scope.filterFor(user);
    if (query.iesId && ownIesId && ownIesId !== query.iesId)
      throw new NotFoundException();
    if (query.iesId && !ownIesId)
      await this.scope.assertIesAccess(user, query.iesId);
    const iesId =
      user.scope.type === 'STUDENT'
        ? user.scope.iesId
        : (ownIesId ?? query.iesId);
    if (studentId && (!iesId || query.iesId)) throw new NotFoundException();
    return { iesId, studentId };
  }
}
