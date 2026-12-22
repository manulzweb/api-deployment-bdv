import { Injectable } from '@nestjs/common';
import { AlertType } from '../../common/enums/index.js';
import type { AcademicPeriod } from '../academic-periods/academic-periods.types.js';
import { AlertSweepDao, type SweepTarget } from './dao/alert-sweep.dao.js';
import { closedWindows } from './rules/sweep-rules.js';

/** Raises and clears the alerts of missing cutoffs and self-reports (F11). */
@Injectable()
export class AlertDetectionService {
  constructor(private readonly dao: AlertSweepDao) {}

  /** Checks one IES in one OPEN period. */
  async check(iesId: string, period: AcademicPeriod, now: Date): Promise<void> {
    const target = { iesId, periodId: period.id };
    const exception = await this.dao.periodException(target);
    // A closed IES can no longer record anything: its alerts stay as they are.
    if (exception?.closed) return;
    // Same rule as getEffectiveDeadline: an extension only if it is later.
    const deadline = new Date(
      Math.max(
        period.gradeDeadline.getTime(),
        exception?.extendedDeadline?.getTime() ?? 0,
      ),
    );
    await this.checkCutoffs(target, deadline, now);
    await this.checkSelfReports(target, period, now);
  }

  private async checkCutoffs(target: SweepTarget, deadline: Date, now: Date) {
    const students =
      deadline < now ? await this.dao.missingCutoffs(target) : [];
    await this.dao.reconcile(
      target,
      AlertType.CUTOFF_MISSING,
      students.map((beneficiaryId) => ({
        beneficiaryId,
        reason: 'Cutoff grades were not submitted before the deadline.',
        since: deadline,
      })),
    );
  }

  private async checkSelfReports(
    target: SweepTarget,
    period: AcademicPeriod,
    now: Date,
  ) {
    const missing = await this.dao.missingSelfReports(
      target,
      closedWindows(period.selfReportWindows, now),
    );
    await this.dao.reconcile(
      target,
      AlertType.SELF_REPORT_MISSING,
      missing.map(({ beneficiaryId, windows }) => ({
        beneficiaryId,
        reason: `Self-report not submitted: ${windows.map((w) => w.name).join(', ')}.`,
        since: new Date(Math.max(...windows.map((w) => w.endDate.getTime()))),
      })),
    );
  }
}
