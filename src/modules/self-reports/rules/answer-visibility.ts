import type { AuthUser } from '../../../common/decorators/index.js';
import type { SelfReport, SelfReportView } from '../self-reports.types.js';
import { isOwnReport, studentIdentityOf } from './student-identity.js';

/**
 * PROVISIONAL and fail-closed, until access to well-being answers is
 * approved: the student who answered sees them; operators, the Secretariat
 * and anyone else get the report metadata and the trend only.
 */
export function withVisibleAnswers(
  report: SelfReport,
  user: AuthUser,
): SelfReportView {
  if (user.scope.type === 'STUDENT') {
    const owner = isOwnReport(studentIdentityOf(user.scope), report);
    if (owner) return report;
  }
  return { ...report, answers: null };
}
