import { describe, expect, it } from 'vitest';
import {
  AverageType,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  MissingCutoffPolicy,
  RiskDimension,
  RiskLevel,
  RuleOperator,
  SingleGradeMode,
} from '../../../common/enums/index.js';
import { createGradingModelSchema } from '../schemas/create-grading-model.schema.js';
import { GRADING_MODEL_TEMPLATES } from './grading-model-templates.js';
import { toContentInput } from './version-content.input.js';
import {
  draftIssues,
  publicationIssues,
  usesWeights,
} from './version-content.rules.js';

const template = (key: string) => {
  const found = GRADING_MODEL_TEMPLATES.find((item) => item.key === key);
  if (!found) throw new Error(`Template ${key} does not exist.`);
  return structuredClone(found.body);
};

const contentOf = (key: string) => toContentInput(template(key));

describe('Grading model templates', () => {
  it.each(GRADING_MODEL_TEMPLATES.map(({ key }) => key))(
    '%s is a valid creation body that can be published',
    (key) => {
      const body = template(key);
      expect(createGradingModelSchema.safeParse(body).success).toBe(true);
      expect(publicationIssues(body.modelType, toContentInput(body))).toEqual(
        [],
      );
    },
  );
});

describe('Version content rules', () => {
  it('accepts five rules of each kind and rejects a sixth', () => {
    const body = template('M1');
    const promotion = {
      indicator: 'grade',
      operator: '>=',
      value: 3,
      blocking: true,
    };
    const risk = {
      indicator: 'grade',
      operator: '<',
      value: 3,
      dimension: 'ACADEMIC',
      level: 'HIGH',
    };
    const valid = {
      ...body,
      promotionRules: Array.from({ length: 5 }, () => promotion),
      riskRules: Array.from({ length: 5 }, () => risk),
    };
    const parsed = createGradingModelSchema.parse(valid);
    expect(toContentInput(parsed).riskRules).toEqual(parsed.riskRules);
    expect(
      createGradingModelSchema.safeParse({
        ...valid,
        riskRules: [...valid.riskRules, risk],
      }).success,
    ).toBe(false);
    expect(
      createGradingModelSchema.safeParse({
        ...valid,
        promotionRules: [...valid.promotionRules, promotion],
      }).success,
    ).toBe(false);
  });

  it('places the components in the order they were sent', () => {
    expect(contentOf('M1').components.map(({ position }) => position)).toEqual([
      1, 2, 3,
    ]);
  });

  it('accepts a 0 to 100 scale and rejects a higher one', () => {
    const body = { ...template('M1'), scaleMax: 100, passingGrade: 60 };
    const parsed = createGradingModelSchema.parse(body);
    expect(publicationIssues(parsed.modelType, toContentInput(parsed))).toEqual(
      [],
    );
    expect(
      createGradingModelSchema.safeParse({ ...body, scaleMax: 100.5 }).success,
    ).toBe(false);
  });

  it('rejects risk rules the engine would ignore', () => {
    const rule = {
      dimension: RiskDimension.ACADEMIC,
      indicator: 'normalizedGrade',
      operator: RuleOperator.LT,
      value: 60,
      level: RiskLevel.HIGH,
      weight: null,
    };
    const issuesOf = (riskRules: (typeof rule)[]) =>
      draftIssues(GradingModelType.CUTOFFS, {
        ...contentOf('M1'),
        riskRules,
      });
    expect(issuesOf([rule])).toEqual([]);
    expect(issuesOf([{ ...rule, indicator: 'mood' }])[0]).toContain(
      'Unknown risk indicator "mood"',
    );
    expect(issuesOf([{ ...rule, level: RiskLevel.NO_DATA }])).toEqual([
      'A risk rule cannot assign the level NO_DATA.',
    ]);
  });

  it('rejects an inverted scale and grades outside it', () => {
    const content = { ...contentOf('M1'), scaleMin: 5, scaleMax: 0 };
    expect(draftIssues(GradingModelType.CUTOFFS, content)).toContain(
      'scaleMin must be lower than scaleMax.',
    );

    const outside = { ...contentOf('M1'), passingGrade: 6, riskThreshold: -1 };
    expect(draftIssues(GradingModelType.CUTOFFS, outside)).toEqual([
      'passingGrade must be within the scale.',
      'riskThreshold must be within the scale.',
    ]);
  });

  it('asks for attendance, English and failed subjects only when tracked', () => {
    const content = {
      ...contentOf('M1'),
      tracksAttendance: true,
      englishMode: EnglishMode.CURRICULAR,
      maxFailedSubjects: 2,
    };
    expect(draftIssues(GradingModelType.CUTOFFS, content)).toEqual([
      'minAttendancePct is required only when tracksAttendance is true.',
      'englishPassingGrade is required only when englishMode applies.',
      'maxFailedSubjects is required only when tracksFailedSubjects is true.',
    ]);
  });

  it('matches the configuration with the model type', () => {
    expect(draftIssues(GradingModelType.SINGLE_GRADE, contentOf('M1'))).toEqual(
      ['A SINGLE_GRADE model needs singleGradeConfig.'],
    );
    expect(draftIssues(GradingModelType.CUTOFFS, contentOf('M4'))).toEqual([
      'A CUTOFFS model needs cutoffConfig.',
    ]);
  });

  it('requires projectProgress only for PROGRESS cutoffs', () => {
    const content = contentOf('M1');
    content.cutoffConfig = {
      gradeType: CutoffGradeType.PROGRESS,
      projectProgress: null,
      missingCutoffPolicy: MissingCutoffPolicy.EXCLUDE,
    };
    expect(draftIssues(GradingModelType.CUTOFFS, content)).toContain(
      'projectProgress is required only when gradeType is PROGRESS.',
    );
  });

  it('allows one grade in DIRECT mode and 2 to 5 when averaging', () => {
    const direct = contentOf('M4');
    direct.components.push({ ...direct.components[0], position: 2, name: 'B' });
    expect(draftIssues(GradingModelType.SINGLE_GRADE, direct)).toEqual([
      'The DIRECT mode has exactly one grade.',
    ]);

    const average = contentOf('AVERAGE');
    average.components = average.components.slice(0, 1);
    average.singleGradeConfig = {
      mode: SingleGradeMode.AVERAGE,
      averageType: null,
    };
    expect(draftIssues(GradingModelType.SINGLE_GRADE, average)).toEqual([
      'The AVERAGE mode needs averageType.',
      'The AVERAGE mode needs 2 to 5 grades.',
    ]);
  });

  it('accepts up to six cutoffs with unique names', () => {
    const content = contentOf('M2');
    content.components = Array.from({ length: 6 }, (_, index) => ({
      name: `Cutoff ${index + 1}`,
      weightPct: null,
      required: true,
      position: index + 1,
    }));
    expect(draftIssues(GradingModelType.CUTOFFS, content)).toEqual([]);

    content.components.push({ ...content.components[0], position: 7 });
    expect(draftIssues(GradingModelType.CUTOFFS, content)).toEqual([
      'A CUTOFFS version has 1 to 6 cutoffs.',
      'Component names must be unique.',
    ]);
  });

  it('averages at most five grades', () => {
    const average = contentOf('AVERAGE');
    average.components = Array.from({ length: 6 }, (_, index) => ({
      name: `Grade ${index + 1}`,
      weightPct: null,
      required: true,
      position: index + 1,
    }));
    expect(draftIssues(GradingModelType.SINGLE_GRADE, average)).toEqual([
      'The AVERAGE mode needs 2 to 5 grades.',
    ]);
  });

  it('takes weights only for weighted cutoffs or a weighted average', () => {
    const content = contentOf('M2');
    content.components[0].weightPct = 50;
    expect(usesWeights(content)).toBe(false);
    expect(draftIssues(GradingModelType.CUTOFFS, content)).toEqual([
      'Only weighted cutoffs or a weighted average take weightPct.',
    ]);

    const average = contentOf('AVERAGE');
    average.singleGradeConfig = {
      mode: SingleGradeMode.AVERAGE,
      averageType: AverageType.WEIGHTED,
    };
    expect(usesWeights(average)).toBe(true);
  });

  it('keeps a draft with incomplete weights but does not publish it', () => {
    const content = contentOf('M1');
    content.components[2].weightPct = null;
    expect(draftIssues(GradingModelType.CUTOFFS, content)).toEqual([]);
    expect(publicationIssues(GradingModelType.CUTOFFS, content)).toEqual([
      'Every weighted component needs a weightPct.',
    ]);
  });

  it('publishes weights that add up to exactly 100, decimals included', () => {
    const content = contentOf('M1');
    content.components[2].weightPct = 39.99;
    expect(publicationIssues(GradingModelType.CUTOFFS, content)).toEqual([
      'The weights must add up to 100 (they add up to 99.99).',
    ]);

    content.components[0].weightPct = 33.33;
    content.components[1].weightPct = 33.33;
    content.components[2].weightPct = 33.34;
    expect(publicationIssues(GradingModelType.CUTOFFS, content)).toEqual([]);
  });
});
