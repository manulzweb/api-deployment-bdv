import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { toPage } from '../../../common/utils/to-page.js';
import { ScopeService } from '../../auth/index.js';
import type { PeriodIesConfig } from '../academic-periods.types.js';
import {
  PeriodIesConfigDao,
  type PeriodIesKey,
} from '../dao/period-ies-config.dao.js';
import type { PeriodIesQueryDto } from '../dto/period-ies-query.dto.js';
import { AcademicPeriodsService } from './academic-periods.service.js';

/**
 * Reads the per-IES settings of a period: extensions, closure requests and
 * closures. An ADMIN sees every IES, an IES_OPERATOR only theirs, and a
 * STUDENT none. Outside the scope the answer is 404, like everywhere else.
 */
@Injectable()
export class PeriodIesQueryService {
  constructor(
    private readonly periods: AcademicPeriodsService,
    private readonly configs: PeriodIesConfigDao,
    private readonly scope: ScopeService,
  ) {}

  /** Settings of the IES within the scope; IES without settings are left out. */
  async findByPeriod(
    periodId: string,
    { page, limit, pendingClosure }: PeriodIesQueryDto,
    user: AuthUser,
  ): Promise<Page<PeriodIesConfig>> {
    await this.periods.findOne(periodId);
    if (user.scope.type === 'STUDENT') return toPage([], 0, { page, limit });

    const iesId = user.scope.type === 'IES' ? user.scope.iesId : undefined;
    const { data, total } = await this.configs.findByPeriod(
      { periodId, iesId, pendingClosure },
      { page, limit },
    );
    return toPage(data, total, { page, limit });
  }

  /** 404 when the IES has no settings in the period yet: it uses the defaults. */
  async findOne(key: PeriodIesKey, user: AuthUser): Promise<PeriodIesConfig> {
    await this.scope.assertIesAccess(user, key.iesId);
    await this.periods.findOne(key.periodId);

    const config = await this.configs.find(key);
    if (!config) {
      throw new NotFoundException(
        `IES "${key.iesId}" has no settings in period "${key.periodId}"; it uses the period defaults.`,
      );
    }
    return config;
  }
}
