import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { BeneficiariesModule } from '../beneficiaries/beneficiaries.module.js';
import {
  BeneficiariesServiceLookup,
  SelfReportBeneficiaryLookup,
} from './beneficiary-lookup.js';
import { PrismaSelfReportDao } from './dao/prisma-self-report.dao.js';
import { PrismaSelfReportFormDao } from './dao/prisma-self-report-form.dao.js';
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
 * module yet. Forms and reports persist in PostgreSQL and the beneficiary is
 * read through HU-06; the trend calculator answers 501 until its formula is
 * approved, so a submission cannot be stored yet.
 */
@Module({
  imports: [CommonModule, AcademicPeriodsModule, BeneficiariesModule],
  providers: [
    SelfReportContextService,
    SelfReportsService,
    SelfReportQueryService,
    { provide: SelfReportFormDao, useClass: PrismaSelfReportFormDao },
    { provide: SelfReportDao, useClass: PrismaSelfReportDao },
    {
      provide: SelfReportBeneficiaryLookup,
      useClass: BeneficiariesServiceLookup,
    },
    {
      provide: SelfReportTrendCalculator,
      useClass: PendingSelfReportTrendCalculator,
    },
  ],
  exports: [SelfReportsService, SelfReportQueryService],
})
export class SelfReportsModule {}
