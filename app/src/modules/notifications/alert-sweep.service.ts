import { Injectable, Logger } from '@nestjs/common';
import { PeriodStatus } from '../../common/enums/index.js';
import { describeError } from '../../common/utils/error-details.js';
import { AcademicPeriodsService } from '../academic-periods/services/academic-periods.service.js';
import { AlertDetectionService } from './alert-detection.service.js';
import { AlertNoticeService } from './alert-notice.service.js';
import { AlertSweepDao } from './dao/alert-sweep.dao.js';

/** OPEN periods checked per sweep; the program runs one or two at a time. */
const MAX_OPEN_PERIODS = 100;

/** Checks every IES for missing records and pending emails. */
@Injectable()
export class AlertSweep {
  private readonly logger = new Logger(AlertSweep.name);

  constructor(
    private readonly dao: AlertSweepDao,
    private readonly periods: AcademicPeriodsService,
    private readonly detection: AlertDetectionService,
    private readonly notices: AlertNoticeService,
  ) {}

  async detect(now = new Date()): Promise<void> {
    const { data: periods } = await this.periods.findAll({
      status: PeriodStatus.OPEN,
      page: 1,
      limit: MAX_OPEN_PERIODS,
    });
    await this.forEachIes(async (iesId) => {
      for (const period of periods) {
        await this.detection.check(iesId, period, now);
        await this.notices.remindSelfReports(iesId, period, now);
      }
    });
  }

  announce(): Promise<void> {
    return this.forEachIes((iesId) => this.notices.announceAlerts(iesId));
  }

  private async forEachIes(work: (iesId: string) => Promise<void>) {
    for (const iesId of await this.dao.institutions()) {
      // One IES that fails (schema still migrating) must not stop the others.
      try {
        await work(iesId);
      } catch (error) {
        this.logger.error(
          `Alert sweep failed for IES ${iesId}: ${describeError(error)}`,
        );
      }
    }
  }
}
