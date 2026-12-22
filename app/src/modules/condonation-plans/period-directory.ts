import { Injectable } from '@nestjs/common';
import { AcademicPeriodsService } from '../academic-periods/services/academic-periods.service.js';

/** Checks the academic period a plan belongs to. */
export abstract class PeriodDirectory {
  /** Throws 404 when the period does not exist. */
  abstract assertExists(periodId: string): Promise<void>;
}

/** Reads the periods through the public service of HU-05. */
@Injectable()
export class AcademicPeriodsDirectory extends PeriodDirectory {
  constructor(private readonly periods: AcademicPeriodsService) {
    super();
  }

  async assertExists(periodId: string): Promise<void> {
    await this.periods.findOne(periodId);
  }
}
