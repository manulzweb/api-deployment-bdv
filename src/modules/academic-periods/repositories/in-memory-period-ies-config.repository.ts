import { Injectable } from '@nestjs/common';
import { InMemoryStore } from '../../../common/persistence/in-memory-store.js';
import type { PeriodIesConfig } from '../academic-periods.types.js';
import {
  PeriodIesConfigRepository,
  type PeriodIesChanges,
  type PeriodIesKey,
} from './period-ies-config.repository.js';

const DEFAULTS = {
  extendedDeadline: null,
  extensionReason: null,
  closed: false,
  closedAt: null,
  closingReason: null,
};

/** Interim repository until `period_ies_configs` exists in the Prisma schema. */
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
