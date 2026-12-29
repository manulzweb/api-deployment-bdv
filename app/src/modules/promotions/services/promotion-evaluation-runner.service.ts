import { IesDataUnavailableException } from '../../../common/exceptions/ies-data-unavailable.exception.js';
import { Injectable } from '@nestjs/common';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { splitIntoBatches } from '../../../common/utils/split-into-batches.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import type { PromotionRule } from '../../grading-models/grading-models.types.js';
import { GradingModelsService } from '../../grading-models/services/grading-models.service.js';
import { SelfReportCompletionService } from '../../self-reports/services/self-report-completion.service.js';
import {
  PromotionEvaluationDao,
  type PromotionCandidateData,
} from '../dao/promotion-evaluation.dao.js';
import {
  PROMOTION_EVALUATION_AUDIT_ENTITY,
  type PromotionEvaluation,
  type PromotionEvaluationItem,
  type PromotionEvaluationRunResult,
} from '../promotions.types.js';
import {
  evaluatePromotionRules,
  type PromotionRuleMetrics,
} from '../rules/promotion-evaluator.rules.js';
import { tallyClassifications } from '../rules/promotion-tally.js';
import { PromotionDao } from '../dao/promotion.dao.js';
import { PromotionContextService } from './promotion-context.service.js';

/**
 * Small: another run waits for a whole batch, and that wait counts against the
 * 5 seconds its transaction may take.
 */
const STUDENTS_PER_BATCH = 25;

/** Which students a run covers; without `beneficiaryIds`, all the active ones. */
export interface EvaluationRun {
  period: AcademicPeriod;
  iesIds: readonly string[];
  userId: string;
  beneficiaryIds?: string[];
}

type RulesByVersion = Map<string, PromotionRule[]>;

interface IesEvaluation {
  iesId: string;
  periodId: string;
  userId: string;
  globalRules: PromotionRule[];
  rulesByVersion: RulesByVersion;
  submittedSelfReports: ReadonlySet<string>;
}

/** Applies the promotion rules to the students of a run and stores the result. */
@Injectable()
export class PromotionEvaluationRunner {
  constructor(
    private readonly evaluationDao: PromotionEvaluationDao,
    private readonly context: PromotionContextService,
    private readonly promotionDao: PromotionDao,
    private readonly gradingModels: GradingModelsService,
    private readonly selfReports: SelfReportCompletionService,
    private readonly audit: AuditLogger,
  ) {}

  async run(run: EvaluationRun): Promise<PromotionEvaluationRunResult> {
    const globalRules = await this.gradingModels.findGlobalPromotionRules();
    const rulesByVersion: RulesByVersion = new Map();
    const evaluatedIds: string[] = [];
    let skippedExecutedCount = 0;
    let unavailable: IesDataUnavailableException | undefined;

    for (const iesId of run.iesIds) {
      // One IES being migrated must not stop the evaluation of the others.
      try {
        const candidates =
          await this.evaluationDao.findEvaluationCandidatesInIes(
            iesId,
            run.period.id,
            run.beneficiaryIds,
          );
        if (candidates.length === 0) continue;

        const submittedSelfReports =
          await this.selfReports.findSubmittedBeneficiaryIdsForPeriod(
            iesId,
            run.period.id,
          );
        await this.loadRules(candidates, rulesByVersion);

        const pending = candidates.filter((item) => !item.promotionResult);
        skippedExecutedCount += candidates.length - pending.length;
        const saved = await this.evaluateInIes(pending, {
          iesId,
          periodId: run.period.id,
          userId: run.userId,
          globalRules,
          rulesByVersion,
          submittedSelfReports,
        });
        // Promoted by someone else while this run was waiting.
        skippedExecutedCount += pending.length - saved.length;
        evaluatedIds.push(...saved);
      } catch (error) {
        if (!(error instanceof IesDataUnavailableException)) throw error;
        unavailable = error;
      }
    }
    // Reported at the end: the answer would not cover every IES asked for.
    if (unavailable) throw unavailable;

    const evaluations = await this.findEvaluated(
      run,
      evaluatedIds,
      skippedExecutedCount,
    );
    return {
      periodId: run.period.id,
      iesId: singleIesOf(run),
      evaluatedCount: evaluatedIds.length,
      skippedExecutedCount,
      ...tallyClassifications(evaluations),
      evaluations,
    };
  }

  /** Adds to `rules` the versions these students use and it does not have. */
  private async loadRules(
    candidates: readonly PromotionCandidateData[],
    rules: RulesByVersion,
  ): Promise<void> {
    const missing = new Set(
      candidates.flatMap(({ tracking }) =>
        tracking && !rules.has(tracking.versionId) ? [tracking.versionId] : [],
      ),
    );
    await Promise.all(
      [...missing].map(async (versionId) => {
        const { version } = await this.gradingModels.findVersion(versionId);
        rules.set(versionId, version.promotionRules);
      }),
    );
  }

  /** One transaction per batch: a large IES does not fit in a single one. */
  private async evaluateInIes(
    candidates: readonly PromotionCandidateData[],
    ies: IesEvaluation,
  ): Promise<string[]> {
    const ids: string[] = [];
    for (const batch of splitIntoBatches(candidates, STUDENTS_PER_BATCH)) {
      const saved = await this.context.runInIes(ies.iesId, async (tx) => {
        // The closure of a period evaluates on its own while people may ask.
        await this.evaluationDao.lockEvaluationsInIes(
          ies.iesId,
          ies.periodId,
          tx,
        );
        const batchIds: string[] = [];
        for (const candidate of batch) {
          const id = await this.evaluateStudent(candidate, ies, tx);
          if (id) batchIds.push(id);
        }
        return batchIds;
      });
      ids.push(...saved);
    }
    return ids;
  }

  private async evaluateStudent(
    candidate: PromotionCandidateData,
    ies: IesEvaluation,
    tx: Transaction,
  ): Promise<string | null> {
    const { beneficiaryId, tracking } = candidate;
    const decision = evaluatePromotionRules({
      metrics: toMetrics(candidate, ies.submittedSelfReports),
      modelRules: tracking
        ? (ies.rulesByVersion.get(tracking.versionId) ?? [])
        : [],
      globalRules: ies.globalRules,
    });

    const previous =
      await this.evaluationDao.findEvaluationByBeneficiaryAndPeriodForUpdate(
        ies.iesId,
        beneficiaryId,
        ies.periodId,
        tx,
      );
    // Read again under the locks: the candidates are older than the wait.
    const promoted =
      await this.promotionDao.findPromotionByBeneficiaryAndPeriod(
        ies.iesId,
        beneficiaryId,
        ies.periodId,
        tx,
      );
    if (promoted) return null;
    const saved = await this.evaluationDao.upsertEvaluationInIes(
      ies.iesId,
      {
        beneficiaryId,
        periodId: ies.periodId,
        trackingRecordId: tracking?.id ?? null,
        currentSemester: candidate.currentSemester,
        programDurationSemesters: candidate.programDurationSemesters,
        computedClassification: decision.computedClassification,
        evaluatedRules: decision.evaluatedRules,
      },
      tx,
    );
    await this.recordAudit(previous, saved, ies, tx);
    return saved.id;
  }

  private async recordAudit(
    previous: PromotionEvaluation | null,
    saved: PromotionEvaluation,
    { iesId, userId }: IesEvaluation,
    tx: Transaction,
  ): Promise<void> {
    await this.audit.record(
      {
        userId,
        action: previous ? AuditAction.UPDATE : AuditAction.CREATE,
        entity: PROMOTION_EVALUATION_AUDIT_ENTITY,
        entityId: saved.id,
        iesId,
        studentId: saved.beneficiaryId,
        ...(previous && {
          oldValue: {
            computedClassification: previous.computedClassification,
            effectiveClassification: previous.effectiveClassification,
          },
        }),
        newValue: {
          computedClassification: saved.computedClassification,
          effectiveClassification: saved.effectiveClassification,
          periodId: saved.periodId,
        },
      },
      tx,
    );
  }

  /** The stored evaluations; only those of this run when it named students. */
  private async findEvaluated(
    run: EvaluationRun,
    evaluatedIds: readonly string[],
    skippedCount: number,
  ): Promise<PromotionEvaluationItem[]> {
    const iesId = singleIesOf(run);
    const { data } = await this.evaluationDao.findEvaluationsConsolidated(
      { periodId: run.period.id, ...(iesId !== null && { iesId }) },
      { page: 1, limit: Math.max(evaluatedIds.length + skippedCount, 100) },
    );
    if (!run.beneficiaryIds?.length) return data;
    const ids = new Set(evaluatedIds);
    return data.filter((item) => ids.has(item.evaluation.id));
  }
}

function singleIesOf({ iesIds }: EvaluationRun): string | null {
  return iesIds.length === 1 ? (iesIds[0] ?? null) : null;
}

function toMetrics(
  { beneficiaryId, tracking }: PromotionCandidateData,
  submittedSelfReports: ReadonlySet<string>,
): PromotionRuleMetrics {
  return {
    trackingStatus: tracking?.status ?? null,
    finalGrade: tracking?.finalGrade ?? null,
    normalizedGrade: tracking?.normalizedGrade ?? null,
    academicStatus: tracking?.academicStatus ?? null,
    failedSubjects: tracking?.failedSubjects ?? null,
    attendancePct: tracking?.attendancePct ?? null,
    englishPassed: tracking?.englishPassed ?? null,
    selfReportSubmitted: submittedSelfReports.has(beneficiaryId),
  };
}
