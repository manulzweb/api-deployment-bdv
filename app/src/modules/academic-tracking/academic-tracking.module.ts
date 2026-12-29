import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { RiskModule } from '../risk/risk.module.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { AcademicTrackingController } from './academic-tracking.controller.js';
import { CutoffGradeDao } from './dao/cutoff-grade.dao.js';
import { EffectiveGradingModelDao } from './dao/effective-grading-model.dao.js';
import { PrismaCutoffGradeDao } from './dao/prisma-cutoff-grade.dao.js';
import { PrismaEffectiveGradingModelDao } from './dao/prisma-effective-grading-model.dao.js';
import { PrismaTrackingConsolidatedDao } from './dao/prisma-tracking-consolidated.dao.js';
import { PrismaTrackingGenerationDao } from './dao/prisma-tracking-generation.dao.js';
import { PrismaTrackingRecordDao } from './dao/prisma-tracking-record.dao.js';
import { TrackingConsolidatedDao } from './dao/tracking-consolidated.dao.js';
import { TrackingGenerationDao } from './dao/tracking-generation.dao.js';
import { TrackingRecordDao } from './dao/tracking-record.dao.js';
import { BeneficiaryEventsListener } from './listeners/beneficiary-events.listener.js';
import { TrackingEventsListener } from './listeners/tracking-events.listener.js';
import {
  GradeCalculator,
  PureGradeCalculator,
} from './rules/grade-calculator.js';
import { TrackingConsolidatedService } from './services/tracking-consolidated.service.js';
import { CutoffChangeService } from './services/cutoff-change.service.js';
import { TrackingContextService } from './services/tracking-context.service.js';
import { TrackingEvents } from './services/tracking-events.service.js';
import { TrackingGenerationService } from './services/tracking-generation.service.js';
import { TrackingModelsService } from './services/tracking-models.service.js';
import { TrackingRiskService } from './services/tracking-risk.service.js';
import { TrackingCutoffGradesService } from './services/tracking-cutoff-grades.service.js';
import { TrackingMetricsService } from './services/tracking-metrics.service.js';
import { TrackingRecordsService } from './services/tracking-records.service.js';
import { TrackingWorkflowService } from './services/tracking-workflow.service.js';

/** Student academic tracking sheets, cutoff capture, calculations and lifecycle. */
@Module({
  imports: [CommonModule, AcademicPeriodsModule, RiskModule],
  controllers: [AcademicTrackingController],
  providers: [
    CutoffChangeService,
    TrackingContextService,
    TrackingEvents,
    TrackingGenerationService,
    TrackingModelsService,
    TrackingRiskService,
    TrackingRecordsService,
    TrackingCutoffGradesService,
    TrackingMetricsService,
    TrackingWorkflowService,
    TrackingConsolidatedService,
    TrackingEventsListener,
    BeneficiaryEventsListener,
    { provide: TrackingGenerationDao, useClass: PrismaTrackingGenerationDao },
    { provide: TrackingRecordDao, useClass: PrismaTrackingRecordDao },
    { provide: CutoffGradeDao, useClass: PrismaCutoffGradeDao },
    {
      provide: TrackingConsolidatedDao,
      useClass: PrismaTrackingConsolidatedDao,
    },
    {
      provide: EffectiveGradingModelDao,
      useClass: PrismaEffectiveGradingModelDao,
    },
    { provide: GradeCalculator, useClass: PureGradeCalculator },
  ],
  exports: [
    // Lock, scope and period checks of the records, shared with HU-12 (wellbeing).
    TrackingContextService,
    TrackingRecordsService,
    TrackingCutoffGradesService,
    TrackingMetricsService,
    TrackingWorkflowService,
    TrackingConsolidatedService,
    GradeCalculator,
  ],
})
export class AcademicTrackingModule {}
