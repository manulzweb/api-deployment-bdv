import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { StudentRiskRefresher } from '../../common/ports/student-risk-refresher.js';
import { RiskModule } from '../risk/risk.module.js';
import { RiskEngine } from '../risk/services/risk-engine.service.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { BeneficiariesModule } from '../beneficiaries/beneficiaries.module.js';
import {
  BeneficiariesServiceLookup,
  SelfReportBeneficiaryLookup,
} from './beneficiary-lookup.js';
import { PrismaSelfReportDao } from './dao/prisma-self-report.dao.js';
import { PrismaSelfReportFormDao } from './dao/prisma-self-report-form.dao.js';
import { PrismaSelfReportQuestionDao } from './dao/prisma-self-report-question.dao.js';
import { SelfReportFormDao } from './dao/self-report-form.dao.js';
import { SelfReportQuestionDao } from './dao/self-report-question.dao.js';
import { SelfReportDao } from './dao/self-report.dao.js';
import { SelfReportAvailabilityController } from './self-report-availability.controller.js';
import { SelfReportExportsController } from './self-report-exports.controller.js';
import { SelfReportFormsController } from './self-report-forms.controller.js';
import { SelfReportQuestionsController } from './self-report-questions.controller.js';
import { SelfReportsController } from './self-reports.controller.js';
import { SelfReportCompletionService } from './services/self-report-completion.service.js';
import { SelfReportContextService } from './services/self-report-context.service.js';
import { SelfReportExportService } from './services/self-report-export.service.js';
import { SelfReportFormCatalog } from './services/self-report-form-catalog.service.js';
import { SelfReportFormsService } from './services/self-report-forms.service.js';
import { SelfReportQueryService } from './services/self-report-query.service.js';
import { SelfReportsService } from './services/self-reports.service.js';

/**
 * Student self-reports (HU-14): the question bank and the form versions the
 * administrator configures, the student's submission with its answers and
 * trend, and the queries and export of section F8.5. Everything persists in
 * PostgreSQL: the bank and the versions in public, the reports and their
 * answers in the schema of each IES. The beneficiary is read through HU-06.
 */
@Module({
  imports: [
    CommonModule,
    AcademicPeriodsModule,
    BeneficiariesModule,
    RiskModule,
  ],
  controllers: [
    SelfReportQuestionsController,
    SelfReportFormsController,
    SelfReportAvailabilityController,
    SelfReportsController,
    SelfReportExportsController,
  ],
  providers: [
    SelfReportFormCatalog,
    SelfReportContextService,
    SelfReportFormsService,
    SelfReportsService,
    SelfReportQueryService,
    SelfReportExportService,
    SelfReportCompletionService,
    { provide: SelfReportQuestionDao, useClass: PrismaSelfReportQuestionDao },
    { provide: SelfReportFormDao, useClass: PrismaSelfReportFormDao },
    { provide: SelfReportDao, useClass: PrismaSelfReportDao },
    {
      provide: SelfReportBeneficiaryLookup,
      useClass: BeneficiariesServiceLookup,
    },
    {
      provide: StudentRiskRefresher,
      inject: [RiskEngine],
      useFactory: (engine: RiskEngine): StudentRiskRefresher => ({
        async refresh(student, tx) {
          await engine.recalculate(student, tx);
        },
      }),
    },
  ],
  exports: [SelfReportCompletionService],
})
export class SelfReportsModule {}
