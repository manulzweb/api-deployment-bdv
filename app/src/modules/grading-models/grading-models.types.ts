import type { BaseEntity } from '../../common/entities/base.entity.js';
import type {
  AverageType,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  GradingModelVersionStatus,
  MissingCutoffPolicy,
  Periodicity,
  RiskDimension,
  RiskLevel,
  RuleOperator,
  SingleGradeMode,
} from '../../common/enums/index.js';

/** Header of a grading model (`grading_models`), shared by every IES. */
export interface GradingModel extends BaseEntity {
  /** Unique code in upper case, e.g. `CUTOFFS_3_WEIGHTED`. */
  code: string;
  name: string;
  modelType: GradingModelType;
  active: boolean;
}

/** Configuration of a CUTOFFS version (`cutoff_configs`). */
interface CutoffConfig {
  gradeType: CutoffGradeType;
  /** Only for PROGRESS: project the final grade from the progress. */
  projectProgress: boolean | null;
  missingCutoffPolicy: MissingCutoffPolicy;
}

/** Configuration of a SINGLE_GRADE version (`single_grade_configs`). */
interface SingleGradeConfig {
  mode: SingleGradeMode;
  /** Only for AVERAGE. */
  averageType: AverageType | null;
}

/** A grade (SINGLE_GRADE) or a cutoff (CUTOFFS) of a version. */
interface GradingComponent {
  id: string;
  /** 1 to 6 cutoffs, or 1 to 5 grades, in the order the IES reports them. */
  position: number;
  name: string;
  weightPct: number | null;
  required: boolean;
}

/** Rule checked when a beneficiary is promoted (`promotion_rules`). */
export interface PromotionRule {
  id: string;
  indicator: string;
  operator: RuleOperator;
  value: number;
  blocking: boolean;
}

/** Rule of the risk semaphore (`risk_rules`). */
interface RiskRule {
  id: string;
  dimension: RiskDimension;
  indicator: string;
  operator: RuleOperator;
  value: number;
  level: RiskLevel;
  weight: number | null;
}

/** Scale, rules and structure that a version defines. */
export interface VersionContent {
  scaleMin: number;
  scaleMax: number;
  decimals: number;
  passingGrade: number;
  riskThreshold: number | null;
  periodicity: Periodicity;
  tracksAttendance: boolean;
  minAttendancePct: number | null;
  englishMode: EnglishMode;
  englishPassingGrade: number | null;
  tracksMerits: boolean;
  tracksFailedSubjects: boolean;
  maxFailedSubjects: number | null;
  /** Set only for CUTOFFS versions. */
  cutoffConfig: CutoffConfig | null;
  /** Set only for SINGLE_GRADE versions. */
  singleGradeConfig: SingleGradeConfig | null;
  components: GradingComponent[];
  promotionRules: PromotionRule[];
  riskRules: RiskRule[];
}

type WithoutId<T> = Omit<T, 'id'>;

/** Content as it is received: the DAO gives an id to each child row. */
export interface VersionContentInput extends Omit<
  VersionContent,
  'components' | 'promotionRules' | 'riskRules'
> {
  components: WithoutId<GradingComponent>[];
  promotionRules: WithoutId<PromotionRule>[];
  riskRules: WithoutId<RiskRule>[];
}

/** A version of a grading model (`grading_model_versions` and its child tables). */
export interface GradingModelVersion extends BaseEntity, VersionContent {
  gradingModelId: string;
  version: number;
  sourceVersionId: string | null;
  status: GradingModelVersionStatus;
  publishedById: string | null;
  publishedAt: Date | null;
}

/** A version together with the header of its model. */
export interface GradingModelVersionView {
  model: GradingModel;
  version: GradingModelVersion;
}

/** A model together with all its versions, oldest first. */
export interface GradingModelView {
  model: GradingModel;
  versions: GradingModelVersion[];
}

/**
 * Version used by an IES, or by one of its programs, from a period on
 * (`ies_grading_models`). `createdAt` is the `registered_at` column.
 */
export interface GradingModelAssignment extends BaseEntity {
  iesId: string;
  /** Null: every program of the IES. */
  programId: string | null;
  versionId: string;
  fromPeriodId: string;
  /** Period where the next assignment starts; null while it is in force. */
  toPeriodId: string | null;
  reason: string | null;
  registeredById: string;
}

export const GRADING_MODEL_AUDIT_ENTITY = 'grading_models';
export const GRADING_MODEL_VERSION_AUDIT_ENTITY = 'grading_model_versions';
export const GRADING_MODEL_ASSIGNMENT_AUDIT_ENTITY = 'ies_grading_models';

export const GRADING_MODEL_ASSIGNED_EVENT = 'grading-model.assigned';

/** Payload of `grading-model.assigned`. */
export interface GradingModelAssignedEvent {
  assignmentId: string;
  iesId: string;
  programId: string | null;
  versionId: string;
  fromPeriodId: string;
  userId: string;
}
