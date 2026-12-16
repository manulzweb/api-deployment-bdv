import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { AcademicTrackingController } from './controllers/academic-tracking.controller.js';
import { EffectiveGradingModelDao } from './dao/effective-grading-model.dao.js';
import { PrismaEffectiveGradingModelDao } from './dao/prisma-effective-grading-model.dao.js';
import { PrismaTrackingRecordDao } from './dao/prisma-tracking-record.dao.js';
import { TrackingRecordDao } from './dao/tracking-record.dao.js';
import { TrackingEventsListener } from './listeners/tracking-events.listener.js';
import {
  GradeCalculator,
  PureGradeCalculator,
} from './ports/grade-calculator.js';
import { PendingRiskEvaluator, RiskEvaluator } from './ports/risk-evaluator.js';
import { TrackingConsolidatedService } from './services/tracking-consolidated.service.js';
import { TrackingRecordsService } from './services/tracking-records.service.js';

/** Student academic tracking sheets, cutoff capture, calculations and lifecycle. */
@Module({
  imports: [CommonModule, AcademicPeriodsModule],
  controllers: [AcademicTrackingController],
  providers: [
    TrackingRecordsService,
    TrackingConsolidatedService,
    TrackingEventsListener,
    { provide: TrackingRecordDao, useClass: PrismaTrackingRecordDao },
    {
      provide: EffectiveGradingModelDao,
      useClass: PrismaEffectiveGradingModelDao,
    },
    { provide: GradeCalculator, useClass: PureGradeCalculator },
    { provide: RiskEvaluator, useClass: PendingRiskEvaluator },
  ],
  exports: [TrackingRecordsService, GradeCalculator],
})
export class AcademicTrackingModule {}
