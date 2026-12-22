import { describe, expect, it } from 'vitest';
import {
  AcademicStatus,
  CutoffGradeStatus,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  GradingModelVersionStatus,
  MissingCutoffPolicy,
  Periodicity,
  Role,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import { TrackingRecordMapper } from './tracking-record.mapper.js';

const now = new Date('2026-09-01T15:00:00.000Z');

describe('TrackingRecordMapper', () => {
  it('maps detail, mutation and consolidated pages to ISO-8601 DTOs', () => {
    const detail = {
      record: {
        id: 'tr-1',
        iesId: 'ies-1',
        beneficiaryId: 'ben-1',
        periodId: 'per-1',
        programId: 'prog-1',
        semester: 2,
        versionId: 'ver-1',
        estimatedGrade: 4.1,
        finalGrade: null,
        normalizedGrade: null,
        academicStatus: AcademicStatus.PASSED,
        attendancePct: 95,
        failedSubjects: 0,
        merits: 'Dean list',
        observations: null,
        recommendations: null,
        returnComment: null,
        status: TrackingRecordStatus.OPEN,
        closedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      model: {
        id: 'm-1',
        code: 'M1',
        name: 'Weighted',
        modelType: GradingModelType.CUTOFFS,
        active: true,
        createdAt: now,
        updatedAt: now,
      },
      version: {
        id: 'ver-1',
        gradingModelId: 'm-1',
        version: 1,
        sourceVersionId: null,
        status: GradingModelVersionStatus.PUBLISHED,
        publishedById: 'admin',
        publishedAt: now,
        scaleMin: 0,
        scaleMax: 5,
        decimals: 1,
        passingGrade: 3,
        riskThreshold: 3.3,
        periodicity: Periodicity.SEMIANNUAL,
        tracksAttendance: true,
        minAttendancePct: 80,
        englishMode: EnglishMode.NOT_APPLICABLE,
        englishPassingGrade: null,
        tracksMerits: true,
        tracksFailedSubjects: false,
        maxFailedSubjects: null,
        cutoffConfig: {
          gradeType: CutoffGradeType.WEIGHTED,
          projectProgress: null,
          missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
        },
        singleGradeConfig: null,
        components: [
          {
            id: 'c-1',
            position: 1,
            name: 'Cut 1',
            weightPct: 100,
            required: true,
          },
        ],
        promotionRules: [],
        riskRules: [],
        createdAt: now,
        updatedAt: now,
      },
      cutoffGrades: [
        {
          id: 'cg-1',
          trackingRecordId: 'tr-1',
          componentId: 'c-1',
          grade: 4.1,
          cumulativeGrade: null,
          progressPct: null,
          gradedOn: '2026-09-01',
          notGraded: false,
          notGradedReason: null,
          notes: null,
          status: CutoffGradeStatus.DRAFT,
          correctionReason: null,
          registeredById: 'op-1',
          submittedAt: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
      englishRecord: null,
    };

    const mapped = TrackingRecordMapper.toMutationResponse({
      detail,
      cutoffGrade: detail.cutoffGrades[0],
      warnings: [],
    });
    expect(mapped.trackingRecord.createdAt).toBe(now.toISOString());
    expect(mapped.trackingRecord.gradingModel.code).toBe('M1');
    expect(mapped.cutoffGrade?.gradedOn).toBe('2026-09-01');

    const page = TrackingRecordMapper.toConsolidatedPageResponse({
      data: [
        {
          record: detail.record,
          beneficiaryName: 'Student A',
          documentNumber: '123',
          periodCode: '2026-2',
          programName: 'Systems',
          components: detail.version.components,
          cutoffGrades: detail.cutoffGrades,
          englishRecord: null,
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      },
    });
    expect(page.data[0]?.beneficiaryName).toBe('Student A');
    expect(page.meta.total).toBe(1);
  });

  it('hides the free-text notes from the supervisor only', () => {
    const base = {
      record: {
        id: 'tr-1',
        iesId: 'ies-1',
        beneficiaryId: 'ben-1',
        periodId: 'per-1',
        programId: 'prog-1',
        semester: 2,
        versionId: 'ver-1',
        estimatedGrade: null,
        finalGrade: null,
        normalizedGrade: null,
        academicStatus: AcademicStatus.PASSED,
        attendancePct: null,
        failedSubjects: null,
        merits: null,
        observations: 'Needs follow-up',
        recommendations: 'Refer to counseling',
        returnComment: null,
        status: TrackingRecordStatus.OPEN,
        closedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      beneficiaryName: 'Student A',
      documentNumber: '123',
      periodCode: '2026-2',
      programName: 'Systems',
      components: [],
      cutoffGrades: [],
      englishRecord: null,
    };
    const meta = {
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    };
    const pageFor = (role: Role) =>
      TrackingRecordMapper.toConsolidatedPageResponse(
        { data: [base], meta },
        { role },
      ).data[0];

    expect(pageFor(Role.SUPERVISOR)).toMatchObject({
      observations: null,
      recommendations: null,
    });
    for (const role of [Role.ADMIN, Role.IES_OPERATOR, Role.STUDENT]) {
      expect(pageFor(role)).toMatchObject({
        observations: 'Needs follow-up',
        recommendations: 'Refer to counseling',
      });
    }
  });
});
