import { ConflictException } from '@nestjs/common';
import type { AccessScope } from '../../../common/decorators/index.js';
import type { SelfReport } from '../self-reports.types.js';

type StudentScope = Extract<AccessScope, { type: 'STUDENT' }>;

/** The student behind the session: never taken from the request. */
export interface StudentIdentity {
  beneficiaryId: string;
  iesId: string;
}

/**
 * Beneficiary and IES of a STUDENT scope. Both identify the student: the
 * same beneficiary id in another IES schema is another record. Without an
 * IES the account cannot be placed, so it answers 409.
 */
export function studentIdentityOf(scope: StudentScope): StudentIdentity {
  if (!scope.iesId) {
    throw new ConflictException(
      'The student account is not linked to an institution.',
    );
  }
  return { beneficiaryId: scope.studentId, iesId: scope.iesId };
}

/** Whether the report belongs to that student in that IES. */
export function isOwnReport(
  student: StudentIdentity,
  report: Pick<SelfReport, 'beneficiaryId' | 'iesId'>,
): boolean {
  return (
    report.beneficiaryId === student.beneficiaryId &&
    report.iesId === student.iesId
  );
}
