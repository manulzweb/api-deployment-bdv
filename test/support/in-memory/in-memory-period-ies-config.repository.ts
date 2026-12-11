import { Injectable } from '@nestjs/common';
import { InMemoryStore } from './in-memory-store.js';
import type { PeriodIesConfig } from '../../../src/modules/academic-periods/academic-periods.types.js';
import {
  PeriodIesConfigRepository,
  type PeriodIesChanges,
  type PeriodIesKey,
} from '../../../src/modules/academic-periods/repositories/period-ies-config.repository.js';

const DEFAULTS = {
  extendedDeadline: null,
  extensionReason: null,
  closed: false,
  closedAt: null,
  closingReason: null,
};

/** In-memory repository for the unit and e2e tests, which run without a database. */
@Injectable()
export class InMemoryPeriodIesConfigRepository extends PeriodIesConfigRepository {
  private readonly store = new InMemoryStore<PeriodIesConfig>();

  async find({
    periodId,
    iesId,
  }: PeriodIesKey): Promise<PeriodIesConfig | null> {
    return this.store.find(
      (config) => config.periodId === periodId && config.iesId === iesId,
    );
  }

  async upsert(
    { periodId, iesId }: PeriodIesKey,
    changes: PeriodIesChanges,
  ): Promise<PeriodIesConfig> {
    const existing = await this.find({ periodId, iesId });
    return existing
      ? this.store.update(existing.id, changes)
      : this.store.insert({ ...DEFAULTS, ...changes, periodId, iesId });
  }
}
