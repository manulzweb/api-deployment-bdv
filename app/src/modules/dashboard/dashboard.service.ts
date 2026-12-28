import { ReadCache } from '../../common/ports/read-cache.js';
import { PassThroughReadCache } from '../../common/utils/pass-through-caches.js';
import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import { ScopeService } from '../auth/index.js';
import { DashboardDao, type CountRow } from './dao/dashboard.dao.js';
import type { DashboardAnalytics, DashboardQuery } from './dashboard.schema.js';

@Injectable()
export class DashboardService {
  constructor(
    private readonly dashboard: DashboardDao,
    private readonly scope: ScopeService,
    @Optional()
    private readonly cache: ReadCache = new PassThroughReadCache(),
  ) {}

  async analytics(
    query: DashboardQuery,
    user: AuthUser,
  ): Promise<DashboardAnalytics> {
    const scoped = this.scope.filterFor(user);
    if (query.iesId && scoped.iesId && scoped.iesId !== query.iesId)
      throw new NotFoundException();
    if (query.iesId && !scoped.iesId)
      await this.scope.assertIesAccess(user, query.iesId);
    const iesId =
      user.scope.type === 'STUDENT'
        ? user.scope.iesId
        : (scoped.iesId ?? query.iesId);
    if (scoped.studentId && !iesId) throw new NotFoundException();
    if (scoped.studentId && query.iesId) throw new NotFoundException();

    const {
      statuses,
      tracking,
      academic,
      risks,
      dimensions,
      plans,
      byInstitution,
    } = await this.cache.getOrLoad(
      {
        namespace: 'dashboard',
        // The scope is part of the key: no user can read another's figures.
        key: JSON.stringify([
          user.id,
          user.role,
          iesId,
          scoped.studentId,
          query,
        ]),
        ttlSeconds: 60,
      },
      () =>
        this.dashboard.aggregate({
          ...query,
          iesId,
          studentId: scoped.studentId,
        }),
    );
    const count = (rows: CountRow[], key: string) =>
      Number(rows.find((r) => r.key === key)?.count ?? 0);
    const statusMap = Object.fromEntries(
      statuses.map(({ key, count: n }) => [key, Number(n)]),
    );
    const riskMap = Object.fromEntries(
      risks.map(({ key, count: n }) => [key, Number(n)]),
    );
    const dimensionMap: Record<string, Record<string, number>> = {};
    for (const row of dimensions)
      (dimensionMap[row.dimension] ??= {})[row.level] = Number(row.count);
    const totalBeneficiaries = Object.values(statusMap).reduce(
      (a, b) => a + b,
      0,
    );
    const totalTracking = Number(tracking[0]?.total ?? 0);
    const closedTracking = Number(tracking[0]?.closed ?? 0);
    return {
      beneficiaries: {
        total: totalBeneficiaries,
        active: statusMap.ACTIVE ?? 0,
        byStatus: statusMap,
      },
      tracking: {
        total: totalTracking,
        closed: closedTracking,
        pending: totalTracking - closedTracking,
        completionPct: totalTracking
          ? Math.round((closedTracking / totalTracking) * 1000) / 10
          : 0,
        normalizedGrade: tracking[0]?.normalized ?? null,
        attendancePct: tracking[0]?.attendance ?? null,
        passed: count(academic, 'PASSED'),
        atRisk: count(academic, 'AT_RISK'),
        failed: count(academic, 'FAILED'),
      },
      risk: {
        high: riskMap.HIGH ?? 0,
        withoutData: Math.max(
          0,
          totalBeneficiaries +
            (riskMap.NO_DATA ?? 0) -
            Object.values(riskMap).reduce((a, b) => a + b, 0),
        ),
        byLevel: riskMap,
        byDimension: dimensionMap,
      },
      plans: {
        total: plans.reduce((n, row) => n + Number(row.count), 0),
        inProgress: count(plans, 'IN_PROGRESS'),
        // A student sees a rejected plan in review until the operator returns it.
        pendingReview:
          count(plans, 'IN_REVIEW') +
          (user.scope.type === 'STUDENT' ? count(plans, 'REJECTED') : 0),
      },
      byInstitution: byInstitution.map((row) => ({
        iesId: row.iesId,
        name: row.name,
        beneficiaries: Number(row.beneficiaries),
        highRisk: row.riskByLevel.HIGH ?? 0,
        riskByLevel: row.riskByLevel,
        pendingTracking: Number(row.pendingTracking),
      })),
    };
  }
}
