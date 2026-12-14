import { PERMISSIONS_BY_ROLE, Role } from '../../src/common/enums/index.js';
import type { AuthUser } from '../../src/common/decorators/index.js';
import type { SelfReportForm } from '../../src/modules/self-reports/self-reports.types.js';

/**
 * SYNTHETIC questionnaire for tests. It is not the official questionnaire,
 * whose questions, scales and scoring are still undefined.
 */
export const syntheticForm = (
  overrides: Partial<SelfReportForm> = {},
): SelfReportForm => ({
  id: 'form-v1',
  version: 1,
  active: true,
  createdAt: new Date('2027-01-01T00:00:00.000Z'),
  questions: [
    {
      id: 'q-frequency',
      text: 'Synthetic question A',
      scale: 'FREQUENCY',
      required: true,
    },
    {
      id: 'q-emoji',
      text: 'Synthetic question B',
      scale: 'EMOJI',
      required: true,
    },
    {
      id: 'q-optional',
      text: 'Synthetic question C',
      scale: 'FREQUENCY',
      required: false,
    },
  ],
  ...overrides,
});

/** Answers that fit {@link syntheticForm}. */
export const syntheticAnswers = () => [
  { questionId: 'q-frequency', value: 'SOMETIMES' as const },
  { questionId: 'q-emoji', value: 'LEVEL_3' as const },
];

/** STUDENT session user linked to a beneficiary, as the auth layer builds it. */
export const studentUser = (
  beneficiaryId: string,
  iesId: string | null,
): AuthUser => ({
  id: `user-${beneficiaryId}`,
  sessionId: 'session-student',
  email: `${beneficiaryId}@example.com`,
  name: 'Student',
  role: Role.STUDENT,
  scope: { type: 'STUDENT', studentId: beneficiaryId, iesId },
  permissions: PERMISSIONS_BY_ROLE[Role.STUDENT],
});

export const supervisorUser: AuthUser = {
  id: 'user-supervisor',
  sessionId: 'session-supervisor',
  email: 'supervisor@example.com',
  name: 'Supervisor',
  role: Role.SUPERVISOR,
  scope: { type: 'GLOBAL' },
  permissions: PERMISSIONS_BY_ROLE[Role.SUPERVISOR],
};
