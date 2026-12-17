import type { Page } from '../../../common/dto/page.js';
import type {
  AssignmentListResponseDto,
  AssignmentResponseDto,
  GradingModelListResponseDto,
  TemplateListResponseDto,
  GradingModelHeaderDto,
  GradingModelResponseDto,
  TemplateResponseDto,
  VersionResponseDto,
} from '../dto/grading-model-response.dto.js';
import type {
  GradingModel,
  GradingModelAssignment,
  GradingModelVersion,
  GradingModelVersionView,
  GradingModelView,
} from '../grading-models.types.js';
import type { GradingModelTemplate } from '../rules/grading-model-templates.js';

const toHeader = (model: GradingModel): GradingModelHeaderDto => ({
  id: model.id,
  code: model.code,
  name: model.name,
  modelType: model.modelType,
  active: model.active,
  createdAt: model.createdAt.toISOString(),
  updatedAt: model.updatedAt.toISOString(),
});

const toSummary = (version: GradingModelVersion) => ({
  id: version.id,
  version: version.version,
  status: version.status,
  publishedAt: version.publishedAt?.toISOString() ?? null,
  createdAt: version.createdAt.toISOString(),
});

/** Maps grading models, their versions and assignments to response DTOs. */
export const GradingModelMapper = {
  toModelResponse({
    model,
    versions,
  }: GradingModelView): GradingModelResponseDto {
    return { ...toHeader(model), versions: versions.map(toSummary) };
  },

  toVersionResponse({
    model,
    version,
  }: GradingModelVersionView): VersionResponseDto {
    return {
      id: version.id,
      model: toHeader(model),
      version: version.version,
      sourceVersionId: version.sourceVersionId,
      status: version.status,
      publishedById: version.publishedById,
      publishedAt: version.publishedAt?.toISOString() ?? null,
      scaleMin: version.scaleMin,
      scaleMax: version.scaleMax,
      decimals: version.decimals,
      passingGrade: version.passingGrade,
      riskThreshold: version.riskThreshold,
      periodicity: version.periodicity,
      tracksAttendance: version.tracksAttendance,
      minAttendancePct: version.minAttendancePct,
      englishMode: version.englishMode,
      englishPassingGrade: version.englishPassingGrade,
      tracksMerits: version.tracksMerits,
      tracksFailedSubjects: version.tracksFailedSubjects,
      maxFailedSubjects: version.maxFailedSubjects,
      cutoffConfig: version.cutoffConfig && { ...version.cutoffConfig },
      singleGradeConfig: version.singleGradeConfig && {
        ...version.singleGradeConfig,
      },
      components: version.components.map((component) => ({ ...component })),
      promotionRules: version.promotionRules.map((rule) => ({ ...rule })),
      riskRules: version.riskRules.map((rule) => ({ ...rule })),
      createdAt: version.createdAt.toISOString(),
      updatedAt: version.updatedAt.toISOString(),
    };
  },

  toAssignmentResponse(
    assignment: GradingModelAssignment,
  ): AssignmentResponseDto {
    return {
      id: assignment.id,
      iesId: assignment.iesId,
      programId: assignment.programId,
      versionId: assignment.versionId,
      fromPeriodId: assignment.fromPeriodId,
      toPeriodId: assignment.toPeriodId,
      reason: assignment.reason,
      registeredById: assignment.registeredById,
      registeredAt: assignment.createdAt.toISOString(),
    };
  },

  toTemplateResponse(template: GradingModelTemplate): TemplateResponseDto {
    return structuredClone(template);
  },

  toModelPageResponse({
    data,
    meta,
  }: Page<GradingModelView>): GradingModelListResponseDto {
    return {
      data: data.map((view) => GradingModelMapper.toModelResponse(view)),
      meta,
    };
  },

  toAssignmentPageResponse({
    data,
    meta,
  }: Page<GradingModelAssignment>): AssignmentListResponseDto {
    return {
      data: data.map((assignment) =>
        GradingModelMapper.toAssignmentResponse(assignment),
      ),
      meta,
    };
  },

  toTemplatePageResponse({
    data,
    meta,
  }: Page<GradingModelTemplate>): TemplateListResponseDto {
    return {
      data: data.map((template) =>
        GradingModelMapper.toTemplateResponse(template),
      ),
      meta,
    };
  },
};
