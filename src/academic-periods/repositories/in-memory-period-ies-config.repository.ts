import { Injectable } from '@nestjs/common';
import { InMemoryStore } from '../../common/persistence/in-memory-store.js';
import type { PeriodIesConfig } from '../academic-periods.types.js';
import {
  PeriodIesConfigRepository,
  type PeriodIesChanges,
  type PeriodIesKey,
} from './period-ies-config.repository.js';

const DEFAULTS = {
  fechaLimiteExtendida: null,
  motivoAmpliacion: null,
  cerrado: false,
  fechaCierreIes: null,
  motivoCierre: null,
};

/** Interim repository until `periodos_ies_config` exists in the Prisma schema. */
@Injectable()
export class InMemoryPeriodIesConfigRepository extends PeriodIesConfigRepository {
  private readonly store = new InMemoryStore<PeriodIesConfig>();

  async find({
    periodoId,
    iesId,
  }: PeriodIesKey): Promise<PeriodIesConfig | null> {
    return this.store.find(
      (config) => config.periodoId === periodoId && config.iesId === iesId,
    );
  }

  async upsert(
    { periodoId, iesId }: PeriodIesKey,
    changes: PeriodIesChanges,
  ): Promise<PeriodIesConfig> {
    const existing = await this.find({ periodoId, iesId });
    return existing
      ? this.store.update(existing.id, changes)
      : this.store.insert({ ...DEFAULTS, ...changes, periodoId, iesId });
  }
}
