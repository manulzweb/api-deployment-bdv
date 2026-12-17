import type { AuthUser } from '../../../common/decorators/index.js';
import { Role } from '../../../common/enums/index.js';
import type { SelfReport } from '../self-reports.types.js';
import { isOwnReport, studentIdentityOf } from './student-identity.js';

/**
 * Who receives the answers of a report and the questions they answered:
 * - the administrator, as the functional description asks (detail with the
 *   questions of the version answered and the option chosen for each one);
 * - the student who answered (PROVISIONAL, pending a decision on what the
 *   student may see after submitting).
 * Operators, the Secretariat and everyone else get the metadata and the
 * trend only, until their access is approved.
 */
export function canSeeAnswers(report: SelfReport, user: AuthUser): boolean {
  if (user.role === Role.ADMIN) return true;
  if (user.scope.type !== 'STUDENT') return false;
  return isOwnReport(studentIdentityOf(user.scope), report);
}

/**
 * Who receives the scoring of the form a report answered (the score of each
 * option and which questions count): the administrator only. The student
 * who sees its own answers gets the questions and options without scores,
 * as when it answers them, so the scale cannot be read back from a detail.
 */
export function canSeeScores(user: AuthUser): boolean {
  return user.role === Role.ADMIN;
}

/**
 * Who may download the answers (the DETAILED export): the administrator
 * only, the same users who see them in the detail, minus the student. The
 * functional design lists the answers among the export columns; operators
 * and the Secretariat keep the summary until their access is approved.
 */
export function canExportAnswers(user: AuthUser): boolean {
  return user.role === Role.ADMIN;
}
