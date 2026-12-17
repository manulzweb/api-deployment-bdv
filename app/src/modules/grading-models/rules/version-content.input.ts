import type { UpdateVersionDto } from '../dto/update-version.dto.js';
import type { VersionContentInput } from '../grading-models.types.js';

/** Content of a request, with each component placed in the order it was sent. */
export function toContentInput(dto: UpdateVersionDto): VersionContentInput {
  return {
    scaleMin: dto.scaleMin,
    scaleMax: dto.scaleMax,
    decimals: dto.decimals,
    passingGrade: dto.passingGrade,
    riskThreshold: dto.riskThreshold,
    periodicity: dto.periodicity,
    tracksAttendance: dto.tracksAttendance,
    minAttendancePct: dto.minAttendancePct,
    englishMode: dto.englishMode,
    englishPassingGrade: dto.englishPassingGrade,
    tracksMerits: dto.tracksMerits,
    tracksFailedSubjects: dto.tracksFailedSubjects,
    maxFailedSubjects: dto.maxFailedSubjects,
    cutoffConfig: dto.cutoffConfig,
    singleGradeConfig: dto.singleGradeConfig && {
      mode: dto.singleGradeConfig.mode,
      averageType: dto.singleGradeConfig.averageType ?? null,
    },
    components: dto.components.map((component, index) => ({
      ...component,
      position: index + 1,
    })),
    promotionRules: dto.promotionRules,
    riskRules: dto.riskRules,
  };
}
