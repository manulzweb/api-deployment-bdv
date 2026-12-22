import {
  AverageType,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  MissingCutoffPolicy,
  Periodicity,
  SingleGradeMode,
} from '../../../common/enums/index.js';
import type { CreateGradingModelDto } from '../dto/create-grading-model.dto.js';

export interface GradingModelTemplate {
  key: string;
  title: string;
  description: string;
  body: CreateGradingModelDto;
}

const DEFAULT_PASSING_GRADE = 3;

/** Values every template shares: scale 0–5, passing grade 3.0, one decimal. */
const BASE = {
  scaleMin: 0,
  scaleMax: 5,
  decimals: 1,
  passingGrade: DEFAULT_PASSING_GRADE,
  riskThreshold: DEFAULT_PASSING_GRADE,
  periodicity: Periodicity.SEMIANNUAL,
  tracksAttendance: false,
  minAttendancePct: null,
  englishMode: EnglishMode.NOT_APPLICABLE,
  englishPassingGrade: null,
  tracksMerits: false,
  tracksFailedSubjects: false,
  maxFailedSubjects: null,
  promotionRules: [],
  riskRules: [],
} satisfies Partial<CreateGradingModelDto>;

const component = (name: string, weightPct: number | null = null) => ({
  name,
  weightPct,
  required: true,
});

const cutoffs = (
  gradeType: CutoffGradeType,
  projectProgress: boolean | null,
) => ({
  modelType: GradingModelType.CUTOFFS,
  cutoffConfig: {
    gradeType,
    projectProgress,
    missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
  },
  singleGradeConfig: null,
});

/**
 * Starting points of the MVP (section 4.3 of the functional design). M5 to M7
 * are out of the MVP: the two model types already cover the custom case.
 */
export const GRADING_MODEL_TEMPLATES: readonly GradingModelTemplate[] = [
  {
    key: 'M1',
    title: 'Weighted cutoffs',
    description:
      'Each cutoff has a weight; the final grade is the sum of grade × weight.',
    body: {
      ...BASE,
      ...cutoffs(CutoffGradeType.WEIGHTED, null),
      code: 'CUTOFFS_3_WEIGHTED',
      name: '3 weighted cutoffs',
      components: [
        component('First cutoff', 30),
        component('Second cutoff', 30),
        component('Final cutoff', 40),
      ],
    },
  },
  {
    key: 'M2',
    title: 'Cumulative cutoffs',
    description:
      'Each cutoff reports the grade accumulated so far; the final grade is the last one.',
    body: {
      ...BASE,
      ...cutoffs(CutoffGradeType.CUMULATIVE, null),
      code: 'CUTOFFS_3_CUMULATIVE',
      name: '3 cumulative cutoffs',
      components: [
        component('Cutoff 1'),
        component('Cutoff 2'),
        component('Cutoff 3'),
      ],
    },
  },
  {
    key: 'M3',
    title: 'Progress percentage',
    description:
      'Each cutoff reports the accumulated grade and the share of the period evaluated; the system projects the final grade.',
    body: {
      ...BASE,
      ...cutoffs(CutoffGradeType.PROGRESS, true),
      code: 'CUTOFFS_3_PROGRESS',
      name: '3 cutoffs with progress',
      components: [
        component('Cutoff 1'),
        component('Cutoff 2'),
        component('Cutoff 3'),
      ],
    },
  },
  {
    key: 'M4',
    title: 'Single final grade',
    description: 'The IES reports only the final grade of the period.',
    body: {
      ...BASE,
      modelType: GradingModelType.SINGLE_GRADE,
      cutoffConfig: null,
      singleGradeConfig: { mode: SingleGradeMode.DIRECT, averageType: null },
      code: 'SINGLE_GRADE_DIRECT',
      name: 'Single final grade',
      components: [component('Final grade')],
    },
  },
  {
    key: 'AVERAGE',
    title: 'Average of grades',
    description: 'The final grade is the simple average of 2 to 5 grades.',
    body: {
      ...BASE,
      modelType: GradingModelType.SINGLE_GRADE,
      cutoffConfig: null,
      singleGradeConfig: {
        mode: SingleGradeMode.AVERAGE,
        averageType: AverageType.SIMPLE,
      },
      code: 'SINGLE_GRADE_AVERAGE_3',
      name: 'Average of 3 grades',
      components: [
        component('Grade 1'),
        component('Grade 2'),
        component('Grade 3'),
      ],
    },
  },
];
