import { ImprovementService } from './services/improvement.service.js';
import { ImprovementDao } from './dao/improvement.dao.js';
import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { RiskModule } from '../risk/risk.module.js';
import { RiskEngine } from '../risk/services/risk-engine.service.js';
import { PromotionRiskEvaluator } from '../../common/ports/promotion-risk-evaluator.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { AcademicTrackingModule } from '../academic-tracking/academic-tracking.module.js';
import { BeneficiariesModule } from '../beneficiaries/beneficiaries.module.js';
import { SelfReportsModule } from '../self-reports/self-reports.module.js';
import { PrismaPromotionEvaluationDao } from './dao/prisma-promotion-evaluation.dao.js';
import { PrismaPromotionExceptionDao } from './dao/prisma-promotion-exception.dao.js';
import { PrismaPromotionDao } from './dao/prisma-promotion.dao.js';
import { PromotionEvaluationDao } from './dao/promotion-evaluation.dao.js';
import { PromotionExceptionDao } from './dao/promotion-exception.dao.js';
import { PromotionDao } from './dao/promotion.dao.js';
import { PromotionEventsListener } from './listeners/promotion-events.listener.js';
import { PromotionsController } from './promotions.controller.js';
import { PromotionContextService } from './services/promotion-context.service.js';
import { PromotionEvaluationRunner } from './services/promotion-evaluation-runner.service.js';
import { PromotionEvaluationsService } from './services/promotion-evaluations.service.js';
import { PromotionExceptionsService } from './services/promotion-exceptions.service.js';
import { PromotionExecutionService } from './services/promotion-execution.service.js';
import { StudentPromotionService } from './services/student-promotion.service.js';

/** Student promotion evaluations, exception approvals and semester execution (F6). */
@Module({
  imports: [
    CommonModule,
    RiskModule,
    AcademicPeriodsModule,
    AcademicTrackingModule,
    BeneficiariesModule,
    SelfReportsModule,
  ],
  controllers: [PromotionsController],
  providers: [
    ImprovementService,
    ImprovementDao,
    PromotionContextService,
    PromotionEvaluationRunner,
    StudentPromotionService,
    PromotionEvaluationsService,
    PromotionExceptionsService,
    PromotionExecutionService,
    PromotionEventsListener,
    { provide: PromotionEvaluationDao, useClass: PrismaPromotionEvaluationDao },
    { provide: PromotionExceptionDao, useClass: PrismaPromotionExceptionDao },
    { provide: PromotionDao, useClass: PrismaPromotionDao },
    {
      provide: PromotionRiskEvaluator,
      inject: [RiskEngine],
      useFactory: (engine: RiskEngine): PromotionRiskEvaluator => ({
        async evaluatePromotionRisk({ iesId, beneficiaryId, periodId }, tx) {
          // The period of a promotion is already closed.
          await engine.recalculateClosed(
            { iesId, beneficiaryId, periodId },
            tx,
          );
        },
      }),
    },
  ],
  exports: [
    PromotionEvaluationsService,
    PromotionExceptionsService,
    PromotionExecutionService,
  ],
})
export class PromotionsModule {}
