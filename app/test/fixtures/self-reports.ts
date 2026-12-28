import { PERMISSIONS_BY_ROLE, Role } from '../../src/common/enums/index.js';
import type { AuthUser } from '../../src/common/decorators/index.js';
import type { SubmittedAnswer } from '../../src/modules/self-reports/rules/self-report-answers.js';
import type {
  SelfReportForm,
  SelfReportOption,
  SelfReportQuestion,
  SelfReportResponseType,
  TrendBand,
} from '../../src/modules/self-reports/self-reports.types.js';

/**
 * SYNTHETIC question bank for unit and e2e tests, shaped like the real one
 * (frequency, intensity, binary and a conditional open question). Its
 * scores and bands are NOT the official scoring, which is still to be
 * approved: they only prove that the calculator follows the configuration,
 * reversed questions included.
 */
const OPTIONS_BY_TYPE: Record<
  SelfReportResponseType,
  { value: string; label: string; score: number }[]
> = {
  FREQUENCY: [
    { value: 'ALWAYS', label: 'Siempre', score: 4 },
    { value: 'FREQUENTLY', label: 'Frecuentemente', score: 3 },
    { value: 'SOMETIMES', label: 'A veces', score: 2 },
    { value: 'RARELY', label: 'Rara vez', score: 1 },
    { value: 'NEVER', label: 'Nunca', score: 0 },
  ],
  INTENSITY: [
    { value: 'A_LOT', label: 'Mucho', score: 4 },
    { value: 'QUITE_A_LOT', label: 'Bastante', score: 3 },
    { value: 'FAIR', label: 'Regular', score: 1 },
  ],
  BINARY: [
    { value: 'YES', label: 'Sí', score: 4 },
    { value: 'NO', label: 'No', score: 0 },
  ],
  OPEN_TEXT: [],
};

interface SyntheticQuestionSpec {
  id: string;
  responseType: SelfReportResponseType;
  /** Scores in reverse: the highest option scores lowest. */
  reversed?: boolean;
  required?: boolean;
  conditionOptionId?: string;
}

const SYNTHETIC_QUESTIONS: SyntheticQuestionSpec[] = [
  { id: 'sq-1', responseType: 'FREQUENCY' },
  { id: 'sq-2', responseType: 'INTENSITY' },
  // Like Q17: answering YES means the student needs more support.
  { id: 'sq-3', responseType: 'BINARY', reversed: true },
  // Like Q18: shown only after YES in sq-3.
  {
    id: 'sq-4',
    responseType: 'OPEN_TEXT',
    required: false,
    conditionOptionId: 'sq-3-yes',
  },
  { id: 'sq-5', responseType: 'FREQUENCY', reversed: true },
];

/** Synthetic option id, built like the bank's: `<question>-<value>`. */
export const optionId = (questionId: string, value: string): string =>
  `${questionId}-${value.toLowerCase().replaceAll('_', '-')}`;

function syntheticOptions(spec: SyntheticQuestionSpec): SelfReportOption[] {
  const options = OPTIONS_BY_TYPE[spec.responseType];
  const top = Math.max(0, ...options.map(({ score }) => score));
  return options.map(({ value, label, score }, index) => ({
    id: optionId(spec.id, value),
    questionId: spec.id,
    label,
    value,
    score: spec.reversed ? top - score : score,
    displayOrder: index + 1,
  }));
}

/** The synthetic bank; `scored: false` leaves every score null. */
export const syntheticBank = (
  { scored }: { scored: boolean } = { scored: true },
): SelfReportQuestion[] =>
  SYNTHETIC_QUESTIONS.map((spec, index) => ({
    id: spec.id,
    code: `S${index + 1}`,
    text: `Synthetic question ${index + 1}`,
    responseType: spec.responseType,
    required: spec.required ?? true,
    scored: spec.responseType !== 'OPEN_TEXT',
    displayOrder: index + 1,
    conditionOptionId: spec.conditionOptionId ?? null,
    options: syntheticOptions(spec).map((option) =>
      scored ? option : { ...option, score: null },
    ),
  }));

/** SYNTHETIC bands on the 0–4 scale of the synthetic bank. */
export const syntheticBands = (): TrendBand[] => [
  { trend: 'ON_ALERT', minimum: 0 },
  { trend: 'NEUTRAL', minimum: 1.5 },
  { trend: 'POSITIVE', minimum: 2.5 },
  { trend: 'VERY_POSITIVE', minimum: 3.5 },
];

/** The points of every option of the synthetic bank, as the API takes them. */
export const syntheticOptionScores = () =>
  syntheticBank().flatMap(({ options }) =>
    options.map(({ id, score }) => ({ optionId: id, score: score ?? 0 })),
  );

/** A stored version enabling every synthetic question, with its copy of them. */
export const syntheticForm = (
  overrides: Partial<SelfReportForm> = {},
): SelfReportForm => ({
  id: 'form-v1',
  version: 1,
  active: true,
  createdAt: new Date('2027-01-01T00:00:00.000Z'),
  trendBands: syntheticBands(),
  legacy: false,
  questions: syntheticBank(),
  ...overrides,
});

/**
 * A complete submission of the synthetic form: `frequency` for sq-1, its
 * intensity match for sq-2, NO in sq-3 (so sq-4 stays hidden) and `reverse`
 * for the reversed sq-5.
 */
export const syntheticAnswers = ({
  frequency = 'ALWAYS',
  intensity = 'A_LOT',
  reverse = 'NEVER',
}: {
  frequency?: string;
  intensity?: string;
  reverse?: string;
} = {}): SubmittedAnswer[] => [
  { questionId: 'sq-1', optionId: optionId('sq-1', frequency) },
  { questionId: 'sq-2', optionId: optionId('sq-2', intensity) },
  { questionId: 'sq-3', optionId: optionId('sq-3', 'NO') },
  { questionId: 'sq-5', optionId: optionId('sq-5', reverse) },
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
