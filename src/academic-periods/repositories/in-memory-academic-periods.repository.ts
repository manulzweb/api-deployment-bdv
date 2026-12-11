import { Injectable } from '@nestjs/common';
import { InMemoryStore } from '../../common/persistence/in-memory-store.js';
import type { AcademicPeriod } from '../academic-periods.types.js';
import type { PeriodQueryDto } from '../dto/period-query.dto.js';
import {
  AcademicPeriodsRepository,
  type NewPeriod,
} from './academic-periods.repository.js';

/** Interim repository until the `periodos` table exists in the Prisma schema. */
@Injectable()
export class InMemoryAcademicPeriodsRepository extends AcademicPeriodsRepository {
  private readonly store = new InMemoryStore<AcademicPeriod>();

  async create(data: NewPeriod): Promise<AcademicPeriod> {
    return this.store.insert(data);
  }

  async findById(id: string): Promise<AcademicPeriod | null> {
    return this.store.find((period) => period.id === id);
  }

  async findByCode(code: string): Promise<AcademicPeriod | null> {
    return this.store.find(
      (period) => period.codigo.toLowerCase() === code.toLowerCase(),
    );
  }

  async findAll({ estado, search }: PeriodQueryDto): Promise<AcademicPeriod[]> {
    const text = search?.toLowerCase() ?? '';

    return this.store
      .filter(
        (period) =>
          (estado === undefined || period.estado === estado) &&
          period.codigo.toLowerCase().includes(text),
      )
      .sort((a, b) => b.fechaInicio.getTime() - a.fechaInicio.getTime());
  }

  async update(
    id: string,
    changes: Partial<NewPeriod>,
  ): Promise<AcademicPeriod> {
    return this.store.update(id, changes);
  }
}
