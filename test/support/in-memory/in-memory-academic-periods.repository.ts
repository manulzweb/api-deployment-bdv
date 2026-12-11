import { Injectable } from '@nestjs/common';
import { InMemoryStore } from './in-memory-store.js';
import type { AcademicPeriod } from '../../../src/modules/academic-periods/academic-periods.types.js';
import type { PeriodQueryDto } from '../../../src/modules/academic-periods/dto/period-query.dto.js';
import {
  AcademicPeriodsRepository,
  type NewPeriod,
} from '../../../src/modules/academic-periods/repositories/academic-periods.repository.js';

/** In-memory repository for the unit and e2e tests, which run without a database. */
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
      (period) => period.code.toLowerCase() === code.toLowerCase(),
    );
  }

  async findAll({ status, search }: PeriodQueryDto): Promise<AcademicPeriod[]> {
    const text = search?.toLowerCase() ?? '';

    return this.store
      .filter(
        (period) =>
          (status === undefined || period.status === status) &&
          period.code.toLowerCase().includes(text),
      )
      .sort((a, b) => b.startDate.getTime() - a.startDate.getTime());
  }

  async update(
    id: string,
    changes: Partial<NewPeriod>,
  ): Promise<AcademicPeriod> {
    return this.store.update(id, changes);
  }
}
