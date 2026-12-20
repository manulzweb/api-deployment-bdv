import type { Page } from '../../../common/dto/page.js';
import type { AuthUser } from '../../../common/decorators/auth-user.js';
import type { StoredAssessment } from '../risk.types.js';
import { assessmentSchema } from '../schemas/risk-api.schema.js';

/** The student-facing summary never includes underlying observations. */
function toResponse(row: StoredAssessment, user: AuthUser) {
  return assessmentSchema.parse({
    id: row.id,
    beneficiaryId: row.beneficiaryId,
    periodId: row.periodId,
    dimension: row.dimension,
    level: row.level,
    score: row.score,
    trend: row.trend,
    calculatedAt: row.calculatedAt.toISOString(),
    appliedRules: user.scope.type === 'STUDENT' ? null : row.appliedRules,
  });
}
export const RiskMapper = {
  current(rows: StoredAssessment[], user: AuthUser) {
    const { beneficiaryId, periodId } = rows[0];
    const assessments = rows
      .map((row) => toResponse(row, user))
      .sort((a, b) => a.dimension.localeCompare(b.dimension));
    return { beneficiaryId, periodId, assessments };
  },
  history(page: Page<StoredAssessment>, user: AuthUser) {
    return {
      data: page.data.map((row) => toResponse(row, user)),
      meta: page.meta,
    };
  },
};
