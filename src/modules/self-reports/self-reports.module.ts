import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import {
  PendingSelfReportBeneficiaryLookup,
  SelfReportBeneficiaryLookup,
} from './beneficiary-lookup.js';
import { PendingSelfReportDao } from './dao/pending-self-report.dao.js';
import { PendingSelfReportFormDao } from './dao/pending-self-report-form.dao.js';
import { SelfReportFormDao } from './dao/self-report-form.dao.js';
import { SelfReportDao } from './dao/self-report.dao.js';
import { SelfReportContextService } from './services/self-report-context.service.js';
import { SelfReportQueryService } from './services/self-report-query.service.js';
import { SelfReportsService } from './services/self-reports.service.js';
import {
  PendingSelfReportTrendCalculator,
  SelfReportTrendCalculator,
} from './trend-calculator.js';

/**
 * Student self-reports (HU-14).
 *
 * SelfReportsController is NOT in `controllers` on purpose: its routes are a
 * proposal until they are approved, and AppModule does not import this
 * module yet. The pending adapters answer 501 until their owners deliver.
 */
@Module({
  imports: [CommonModule, AcademicPeriodsModule],
  providers: [
    SelfReportContextService,
    SelfReportsService,
    SelfReportQueryService,
    { provide: SelfReportFormDao, useClass: PendingSelfReportFormDao },
    { provide: SelfReportDao, useClass: PendingSelfReportDao },
    {
      provide: SelfReportBeneficiaryLookup,
      useClass: PendingSelfReportBeneficiaryLookup,
    },
    {
      provide: SelfReportTrendCalculator,
      useClass: PendingSelfReportTrendCalculator,
    },
  ],
  exports: [SelfReportsService, SelfReportQueryService],
})
export class SelfReportsModule {}
