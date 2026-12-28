import type { AuditLogger } from '../../src/common/ports/audit-logger.js';
import type { EventPublisher } from '../../src/common/ports/event-publisher.js';
import type { RiskEvaluator } from '../../src/common/ports/risk-evaluator.js';
import type { TenantTransactionRunner } from '../../src/common/ports/tenant-transaction-runner.js';
import type { AcademicPeriodsService } from '../../src/modules/academic-periods/services/academic-periods.service.js';
import type { PeriodIesService } from '../../src/modules/academic-periods/services/period-ies.service.js';
import type { CutoffGradeDao } from '../../src/modules/academic-tracking/dao/cutoff-grade.dao.js';
import type { EffectiveGradingModelDao } from '../../src/modules/academic-tracking/dao/effective-grading-model.dao.js';
import type { TrackingRecordDao } from '../../src/modules/academic-tracking/dao/tracking-record.dao.js';
import { PureGradeCalculator } from '../../src/modules/academic-tracking/rules/grade-calculator.js';
import { CutoffChangeService } from '../../src/modules/academic-tracking/services/cutoff-change.service.js';
import { TrackingContextService } from '../../src/modules/academic-tracking/services/tracking-context.service.js';
import { TrackingCutoffGradesService } from '../../src/modules/academic-tracking/services/tracking-cutoff-grades.service.js';
import { TrackingEvents } from '../../src/modules/academic-tracking/services/tracking-events.service.js';
import { TrackingMetricsService } from '../../src/modules/academic-tracking/services/tracking-metrics.service.js';
import { TrackingModelsService } from '../../src/modules/academic-tracking/services/tracking-models.service.js';
import { TrackingRecordsService } from '../../src/modules/academic-tracking/services/tracking-records.service.js';
import { TrackingRiskService } from '../../src/modules/academic-tracking/services/tracking-risk.service.js';
import { TrackingWorkflowService } from '../../src/modules/academic-tracking/services/tracking-workflow.service.js';
import type { ScopeService } from '../../src/modules/auth/index.js';
import type { GradingModelsService } from '../../src/modules/grading-models/services/grading-models.service.js';

/** The tracking services over the given adapters, without a Nest module. */
export function buildTrackingServices(adapters: {
  trackingDao: TrackingRecordDao & CutoffGradeDao;
  effectiveModels: EffectiveGradingModelDao;
  gradingModels: Pick<GradingModelsService, 'findVersion'>;
  periods: object;
  periodIes: object;
  riskEvaluator: RiskEvaluator;
  scope: unknown;
  transactions: TenantTransactionRunner;
  events: EventPublisher;
  audit: AuditLogger;
}) {
  const { trackingDao, audit } = adapters;
  const context = new TrackingContextService(
    trackingDao,
    adapters.periods as unknown as AcademicPeriodsService,
    adapters.periodIes as unknown as PeriodIesService,
    adapters.scope as ScopeService,
    adapters.transactions,
  );
  const models = new TrackingModelsService(
    adapters.effectiveModels,
    adapters.gradingModels as GradingModelsService,
  );
  const risk = new TrackingRiskService(adapters.riskEvaluator);
  const events = new TrackingEvents(adapters.events);
  const calculator = new PureGradeCalculator();
  return {
    records: new TrackingRecordsService(
      trackingDao,
      trackingDao,
      context,
      models,
      audit,
    ),
    cutoffs: new TrackingCutoffGradesService(
      trackingDao,
      context,
      models,
      new CutoffChangeService(trackingDao, calculator, audit, risk),
      events,
    ),
    metrics: new TrackingMetricsService(
      trackingDao,
      calculator,
      context,
      models,
      audit,
      risk,
      events,
    ),
    workflow: new TrackingWorkflowService(
      trackingDao,
      context,
      models,
      audit,
      risk,
      events,
    ),
  };
}
