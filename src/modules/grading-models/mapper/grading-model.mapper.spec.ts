import { describe, expect, it } from 'vitest';
import {
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  GradingModelVersionStatus,
  MissingCutoffPolicy,
  Periodicity,
} from '../../../common/enums/index.js';
import type {
  GradingModel,
  GradingModelAssignment,
  GradingModelVersion,
} from '../grading-models.types.js';
import { versionResponseSchema } from '../schemas/grading-model-response.schema.js';
import { GradingModelMapper } from './grading-model.mapper.js';

const date = new Date('2026-07-10T14:30:00.000Z');

const model: GradingModel = {
  id: 'model-1',
  code: 'CUTOFFS_3_WEIGHTED',
  name: '3 weighted cutoffs',
  modelType: GradingModelType.CUTOFFS,
  active: true,
  createdAt: date,
  updatedAt: date,
};

const version: GradingModelVersion = {
  id: 'version-1',
  gradingModelId: model.id,
  version: 1,
  sourceVersionId: null,
  status: GradingModelVersionStatus.PUBLISHED,
  publishedById: 'admin',
  publishedAt: date,
  scaleMin: 0,
  scaleMax: 5,
  decimals: 1,
  passingGrade: 3,
  riskThreshold: 3.3,
  periodicity: Periodicity.SEMIANNUAL,
  tracksAttendance: false,
  minAttendancePct: null,
  englishMode: EnglishMode.NOT_APPLICABLE,
  englishPassingGrade: null,
  tracksMerits: false,
  tracksFailedSubjects: false,
  maxFailedSubjects: null,
  cutoffConfig: {
    gradeType: CutoffGradeType.WEIGHTED,
    projectProgress: null,
    missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
  },
  singleGradeConfig: null,
  components: [
    { id: 'c1', position: 1, name: 'First', weightPct: 100, required: true },
  ],
  promotionRules: [],
  riskRules: [],
  createdAt: date,
  updatedAt: date,
};

describe('GradingModelMapper', () => {
  it('maps a version to a response that matches its schema', () => {
    const response = GradingModelMapper.toVersionResponse({ model, version });

    expect(response.model.code).toBe('CUTOFFS_3_WEIGHTED');
    expect(response.publishedAt).toBe('2026-07-10T14:30:00.000Z');
    expect(versionResponseSchema.safeParse(response).success).toBe(true);
  });

  it('summarizes the versions of a model', () => {
    const response = GradingModelMapper.toModelResponse({
      model,
      versions: [version],
    });
    expect(response.versions).toEqual([
      {
        id: 'version-1',
        version: 1,
        status: 'PUBLISHED',
        publishedAt: '2026-07-10T14:30:00.000Z',
        createdAt: '2026-07-10T14:30:00.000Z',
      },
    ]);
  });

  it('exposes createdAt as the registration date of an assignment', () => {
    const assignment: GradingModelAssignment = {
      id: 'a1',
      iesId: 'ies-1',
      programId: null,
      versionId: version.id,
      fromPeriodId: '2026-2',
      toPeriodId: null,
      reason: null,
      registeredById: 'admin',
      createdAt: date,
      updatedAt: date,
    };
    expect(GradingModelMapper.toAssignmentResponse(assignment)).toMatchObject({
      registeredAt: '2026-07-10T14:30:00.000Z',
    });
  });
});
