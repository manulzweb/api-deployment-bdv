import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { PeriodStatus } from '../../common/enums/index.js';
import { describeError } from '../../common/utils/error-details.js';
import { AcademicPeriodsService } from '../academic-periods/services/academic-periods.service.js';
import { AlertDetectionService } from './alert-detection.service.js';
import { AlertNoticeService } from './alert-notice.service.js';
import { AlertSweepDao } from './dao/alert-sweep.dao.js';

/** Detection and self-report reminders read every sheet: run them sparingly. */
const DETECTION_SWEEP_MS = 15 * 60_000;
const NOTICE_SWEEP_MS = 60_000;
/** OPEN periods checked per sweep; the program runs one or two at a time. */
const MAX_OPEN_PERIODS = 100;

/** Polls every IES for missing records and pending emails. */
@Injectable()
export class AlertSweep implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AlertSweep.name);
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly running = new Map<string, Promise<void>>();

  constructor(
    private readonly dao: AlertSweepDao,
    private readonly periods: AcademicPeriodsService,
    private readonly detection: AlertDetectionService,
    private readonly notices: AlertNoticeService,
  ) {}

  onApplicationBootstrap() {
    this.every(DETECTION_SWEEP_MS, 'detection', () => this.detect());
    this.every(NOTICE_SWEEP_MS, 'notice', () => this.announce());
  }

  async onModuleDestroy() {
    this.timers.forEach(clearInterval);
    await Promise.all(this.running.values());
  }

  /** Both passes at once, detection first. */
  async sweep(now = new Date()): Promise<void> {
    await this.detect(now);
    await this.announce();
  }

  private async detect(now = new Date()): Promise<void> {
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

  private announce(): Promise<void> {
    return this.forEachIes((iesId) => this.notices.announceAlerts(iesId));
  }

  /** Repeats a pass, skipping a tick while the previous one still runs. */
  private every(ms: number, name: string, pass: () => Promise<void>) {
    const timer = setInterval(() => {
      if (this.running.has(name)) return;
      const run = pass()
        .catch((error: unknown) => {
          this.logger.error(
            `Alert ${name} sweep failed: ${describeError(error)}`,
          );
        })
        .finally(() => {
          this.running.delete(name);
        });
      this.running.set(name, run);
    }, ms);
    timer.unref();
    this.timers.push(timer);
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
