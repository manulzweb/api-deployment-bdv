import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { toPage } from '../../../common/utils/to-page.js';
import { ScopeService } from '../../auth/index.js';
import type { ConsolidatedTrackingItem } from '../academic-tracking.types.js';
import {
  TrackingConsolidatedDao,
  type TrackingConsolidatedFilter,
} from '../dao/tracking-consolidated.dao.js';
import type { TrackingConsolidatedQueryDto } from '../dto/tracking-consolidated-query.dto.js';

/** Consolidated academic tracking queries scoped by user role (Secretariat, IES or student). */
@Injectable()
export class TrackingConsolidatedService {
  constructor(
    private readonly consolidatedDao: TrackingConsolidatedDao,
    private readonly scope: ScopeService,
  ) {}

  async findAll(
    { page, limit, ...filters }: TrackingConsolidatedQueryDto,
    user: AuthUser,
  ): Promise<Page<ConsolidatedTrackingItem>> {
    const scoped = this.restrictToScope(filters, user);
    if (!scoped) {
      return toPage([], 0, { page, limit });
    }

    const { data, total } = await this.consolidatedDao.findConsolidated(
      scoped,
      {
        page,
        limit,
      },
    );
    return toPage(data, total, { page, limit });
  }

  private restrictToScope(
    filters: TrackingConsolidatedFilter,
    user: AuthUser,
  ): TrackingConsolidatedFilter | null {
    const { iesId, studentId } = this.scope.filterFor(user);
    if (studentId !== undefined) {
      if (user.scope.type !== 'STUDENT' || !user.scope.iesId) return null;
      if (filters.iesId && filters.iesId !== user.scope.iesId) return null;
      if (
        filters.beneficiaryId !== undefined &&
        filters.beneficiaryId !== studentId
      ) {
        return null;
      }
      return { ...filters, iesId: user.scope.iesId, beneficiaryId: studentId };
    }
    if (iesId !== undefined) {
      if (filters.iesId !== undefined && filters.iesId !== iesId) {
        return null;
      }
      return { ...filters, iesId };
    }
    return filters;
  }
}
