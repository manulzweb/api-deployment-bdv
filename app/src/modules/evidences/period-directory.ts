import { Injectable } from '@nestjs/common';
import { AcademicPeriodsService } from '../academic-periods/services/academic-periods.service.js';

/** Checks that an academic period exists, or answers 404. */
export abstract class PeriodDirectory {
  abstract assertExists(periodId: string): Promise<void>;
}

/** Reads the period through the public service of HU-05. */
@Injectable()
export class AcademicPeriodsDirectory extends PeriodDirectory {
  constructor(private readonly periods: AcademicPeriodsService) {
    super();
  }

  async assertExists(periodId: string): Promise<void> {
    await this.periods.findOne(periodId);
  }
}
