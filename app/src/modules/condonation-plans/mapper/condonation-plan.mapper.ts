import type { Page } from '../../../common/dto/page.js';
import type {
  ActivityCatalogItem,
  CondonationPlan,
  CondonationPlanDetail,
  ExecutionRecord,
  PlanVersion,
} from '../condonation-plans.types.js';
import type {
  ActivityCatalogItemResponseDto,
  ActivityCatalogListResponseDto,
} from '../dto/activity-catalog-response.dto.js';
import type { ExecutionResponseDto } from '../dto/execution-response.dto.js';
import type {
  PlanDetailResponseDto,
  PlanListResponseDto,
  PlanSummaryResponseDto,
} from '../dto/plan-response.dto.js';
import type {
  PlanVersionListResponseDto,
  PlanVersionResponseDto,
} from '../dto/plan-version-response.dto.js';
import { planProgress } from '../rules/plan-progress.rules.js';
import { isPlanLocked } from '../rules/plan-status.rules.js';

/** Maps condonation plan entities to response DTOs. */
export const CondonationPlanMapper = {
  toSummary(plan: CondonationPlan): PlanSummaryResponseDto {
    return {
      id: plan.id,
      iesId: plan.iesId,
      beneficiaryId: plan.beneficiaryId,
      periodId: plan.periodId,
      modality: plan.modality,
      year: plan.year,
      objectives: plan.objectives,
      description: plan.description,
      durationValue: plan.durationValue,
      durationUnit: plan.durationUnit,
      intensityHours: plan.intensityHours,
      // Already calendar days: no conversion, so the day never shifts.
      startDate: plan.startDate,
      endDate: plan.endDate,
      status: plan.status,
      isLocked: isPlanLocked(plan.status),
      reviewNotes: plan.reviewNotes,
      version: plan.version,
      rejectionCount: plan.rejectionCount,
      trafficLight: plan.trafficLight,
      createdById: plan.createdById,
      approvedById: plan.approvedById,
      approvedAt: plan.approvedAt?.toISOString() ?? null,
      createdAt: plan.createdAt.toISOString(),
      updatedAt: plan.updatedAt.toISOString(),
    };
  },

  toDetail(plan: CondonationPlanDetail): PlanDetailResponseDto {
    return {
      ...CondonationPlanMapper.toSummary(plan),
      activities: plan.activities.map((activity) => ({ ...activity })),
      progress: planProgress(plan.completedHours, plan.intensityHours),
      evidenceCounts: { ...plan.evidenceCounts },
    };
  },

  toListResponse({ data, meta }: Page<CondonationPlan>): PlanListResponseDto {
    return {
      data: data.map((plan) => CondonationPlanMapper.toSummary(plan)),
      meta,
    };
  },

  toVersion(version: PlanVersion): PlanVersionResponseDto {
    return {
      id: version.id,
      version: version.version,
      status: version.status,
      comment: version.comment,
      content: version.content,
      submittedById: version.submittedById,
      submittedAt: version.submittedAt.toISOString(),
    };
  },

  toVersionList({ data, meta }: Page<PlanVersion>): PlanVersionListResponseDto {
    return {
      data: data.map((version) => CondonationPlanMapper.toVersion(version)),
      meta,
    };
  },

  toExecution({ execution, progress }: ExecutionRecord): ExecutionResponseDto {
    return {
      id: execution.id,
      planId: execution.planId,
      planActivityId: execution.planActivityId,
      executedOn: execution.executedOn,
      hours: execution.hours,
      description: execution.description,
      createdAt: execution.createdAt.toISOString(),
      progress,
    };
  },

  toCatalogItem(item: ActivityCatalogItem): ActivityCatalogItemResponseDto {
    return { id: item.id, name: item.name, isOther: item.isOther };
  },

  toCatalogList({
    data,
    meta,
  }: Page<ActivityCatalogItem>): ActivityCatalogListResponseDto {
    return {
      data: data.map((item) => CondonationPlanMapper.toCatalogItem(item)),
      meta,
    };
  },
};
