/**
 * ROLES AND PERMISSIONS
 *
 * Source: "Beca de tu Vida" functional design, sections 11 (permissions) and
 * 14.2 (MVP roles).
 *
 * This file only says WHAT each role may do. A user's role is NEVER taken from
 * the request: it is read from the database (see
 * src/modules/auth/services/authenticated-user.service.ts).
 */

/** MVP roles (section 14.2) plus the Supervisor of section 3.1. */
export enum Role {
  ADMIN = 'ADMIN', // Secretariat staff
  SUPERVISOR = 'SUPERVISOR', // Secretariat staff who oversee the program
  IES_OPERATOR = 'IES_OPERATOR', // Staff member of an IES
  STUDENT = 'STUDENT', // Scholarship holder
}

export enum Permission {
  IES_CONFIGURE = 'ies:configure',
  GRADING_MODEL_CONFIGURE = 'grading-model:configure',
  STUDENTS_VIEW = 'students:view',
  STUDENTS_MANAGE = 'students:manage',
  BENEFIT_REVERSE = 'benefit:reverse',
  TRACKING_RECORD_CREATE = 'tracking-record:create',
  TRACKING_RECORD_REVIEW = 'tracking-record:review',
  PERIOD_CLOSURE_REQUEST = 'period-closure:request',
  PERIOD_CLOSURE_APPROVE = 'period-closure:approve',
  PERIOD_REOPEN = 'period:reopen', // section 13: Admin only
  PROMOTION_RUN = 'promotion:run',
  PROMOTION_APPROVE_EXCEPTION = 'promotion:approve-exception',
  SELF_REPORT_FILL = 'self-report:fill',
  SELF_REPORT_CONFIGURE = 'self-report:configure', // HU-14: Admin only
  PLAN_EDIT = 'plan:edit',
  PLAN_ACTIVITIES_RECORD = 'plan:activities:record',
  PLAN_APPROVE = 'plan:approve',
  EVIDENCE_UPLOAD = 'evidence:upload',
  REPORTS_VIEW = 'reports:view',
  EXPORT = 'export',
  AUDIT_LOG_VIEW = 'audit-log:view',
  USERS_MANAGE = 'users:manage', // HU-21: Admin only
  // HU-12: wellbeing data is sensitive; REPORTS_VIEW (held by students) does not reach it.
  WELLBEING_VIEW = 'wellbeing:view',
  WELLBEING_RECORD = 'wellbeing:record',
}

/** Section 11 matrix: the permissions of each role. */
export const PERMISSIONS_BY_ROLE: Record<Role, Permission[]> = {
  [Role.ADMIN]: [
    Permission.BENEFIT_REVERSE,
    Permission.IES_CONFIGURE,
    Permission.GRADING_MODEL_CONFIGURE,
    Permission.SELF_REPORT_CONFIGURE,
    Permission.STUDENTS_VIEW,
    Permission.STUDENTS_MANAGE,
    Permission.TRACKING_RECORD_REVIEW,
    Permission.PERIOD_CLOSURE_APPROVE,
    Permission.PERIOD_REOPEN,
    Permission.PROMOTION_RUN,
    Permission.PROMOTION_APPROVE_EXCEPTION,
    Permission.PLAN_APPROVE,
    Permission.EVIDENCE_UPLOAD,
    Permission.REPORTS_VIEW,
    Permission.EXPORT,
    Permission.AUDIT_LOG_VIEW,
    Permission.USERS_MANAGE,
    Permission.WELLBEING_VIEW, // section 11: the Admin reviews tracking records
  ],
  // Section 3.1: approves or rejects plans, reviews risk, views and exports reports.
  [Role.SUPERVISOR]: [
    Permission.BENEFIT_REVERSE,
    Permission.STUDENTS_VIEW,
    Permission.PLAN_APPROVE,
    Permission.REPORTS_VIEW, // includes the risk review
    Permission.EXPORT,
  ],
  [Role.IES_OPERATOR]: [
    Permission.GRADING_MODEL_CONFIGURE, // only if its IES delegates it (see access.policy.ts)
    Permission.STUDENTS_VIEW,
    Permission.STUDENTS_MANAGE,
    Permission.TRACKING_RECORD_CREATE,
    Permission.PERIOD_CLOSURE_REQUEST,
    Permission.PROMOTION_RUN,
    Permission.PLAN_EDIT,
    Permission.PLAN_ACTIVITIES_RECORD, // F9 step 6: operator or student
    Permission.EVIDENCE_UPLOAD,
    Permission.REPORTS_VIEW,
    Permission.EXPORT,
    Permission.WELLBEING_VIEW,
    Permission.WELLBEING_RECORD, // F7: the operator registers the indicators
  ],
  [Role.STUDENT]: [
    Permission.SELF_REPORT_FILL,
    Permission.PLAN_ACTIVITIES_RECORD,
    Permission.EVIDENCE_UPLOAD,
    Permission.REPORTS_VIEW,
  ],
};

/** Whether an account may sign in (HU-21). Anything but ACTIVE is refused. */
export enum UserStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

/** Lifecycle of an IES (HU-01). */
export enum IesStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

/** Schedule (jornada) of an academic program (HU-02). */
export enum ProgramSchedule {
  DAY = 'DAY',
  NIGHT = 'NIGHT',
  MIXED = 'MIXED',
  VIRTUAL = 'VIRTUAL',
}

/** Lifecycle of an academic period (HU-05). */
export enum PeriodStatus {
  SCHEDULED = 'SCHEDULED',
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
}

/**
 * Statuses of a beneficiary (HU-06): ACTIVE plus the three the program
 * distinguishes. What led to a non-active status is a
 * {@link BeneficiaryStatusCause}.
 */
export enum BeneficiaryStatus {
  ACTIVE = 'ACTIVE',
  /** Suspended or frozen (deferred). */
  SUSPENDED = 'SUSPENDED',
  /** Withdrawn or lost the benefit. */
  WITHDRAWN = 'WITHDRAWN',
  /** Graduated, condoned or not. */
  GRADUATED = 'GRADUATED',
}

/**
 * Why a beneficiary is in a non-active status. Each cause belongs to one
 * status (see `CAUSES_BY_STATUS` in the beneficiaries rules); ACTIVE has none.
 */
export enum BeneficiaryStatusCause {
  /** SUSPENDED: suspension decided by the program. */
  SUSPENSION = 'SUSPENSION',
  /** SUSPENDED: the student froze (deferred) the studies. */
  DEFERRAL = 'DEFERRAL',
  /** WITHDRAWN: the student left the program. */
  WITHDRAWAL = 'WITHDRAWAL',
  /** WITHDRAWN: the student lost the benefit; the Secretariat may reverse it. */
  BENEFIT_LOSS = 'BENEFIT_LOSS',
  /** GRADUATED: completed the final semester. */
  GRADUATION = 'GRADUATION',
  /** GRADUATED: the condonation plan was closed with its record. */
  CONDONATION = 'CONDONATION',
}

/** How a grading model reports grades (HU-03): by cutoffs or with a single grade. */
export enum GradingModelType {
  SINGLE_GRADE = 'SINGLE_GRADE',
  CUTOFFS = 'CUTOFFS',
}

/** Lifecycle of a grading model version: a PUBLISHED version is frozen. */
export enum GradingModelVersionStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

/** SINGLE_GRADE: the grade the IES reports, or the average of several grades. */
export enum SingleGradeMode {
  DIRECT = 'DIRECT',
  AVERAGE = 'AVERAGE',
}

export enum AverageType {
  SIMPLE = 'SIMPLE',
  WEIGHTED = 'WEIGHTED',
}

/** CUTOFFS: how the IES reports each cutoff (M1, M2 and M3 of the functional design). */
export enum CutoffGradeType {
  WEIGHTED = 'WEIGHTED',
  CUMULATIVE = 'CUMULATIVE',
  PROGRESS = 'PROGRESS',
}

/** What happens with a cutoff that has no grade. */
export enum MissingCutoffPolicy {
  EXCLUDE = 'EXCLUDE',
  ZERO = 'ZERO',
}

export enum Periodicity {
  SEMIANNUAL = 'SEMIANNUAL',
  QUARTERLY = 'QUARTERLY',
  FOUR_MONTH = 'FOUR_MONTH',
  ANNUAL = 'ANNUAL',
}

export enum EnglishMode {
  NOT_APPLICABLE = 'NOT_APPLICABLE',
  CURRICULAR = 'CURRICULAR',
  EXTRACURRICULAR = 'EXTRACURRICULAR',
}

/** Dimension of the risk semaphore that a risk rule feeds. */
export enum RiskDimension {
  ACADEMIC = 'ACADEMIC',
  WELLBEING = 'WELLBEING',
  LIFE_PROJECT = 'LIFE_PROJECT',
  CONDONATION = 'CONDONATION',
  OVERALL = 'OVERALL',
}

/** Alerts the system raises: the risk engine and the notification sweep. */
export enum AlertType {
  RISK_ESCALATION = 'RISK_ESCALATION',
  CUTOFF_MISSING = 'CUTOFF_MISSING',
  SELF_REPORT_MISSING = 'SELF_REPORT_MISSING',
}

/** Lifecycle of alerts and tasks. */
export enum FollowUpStatus {
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
}

export enum RiskLevel {
  NO_DATA = 'NO_DATA',
  MINIMAL = 'MINIMAL',
  LOW = 'LOW',
  MODERATE = 'MODERATE',
  HIGH = 'HIGH',
}

export enum RiskTrend {
  IMPROVING = 'IMPROVING',
  STABLE = 'STABLE',
  WORSENING = 'WORSENING',
}

export enum RiskAggregation {
  WORST = 'WORST',
  WEIGHTED = 'WEIGHTED',
}

/** Comparison of a promotion or risk rule. */
export enum RuleOperator {
  LT = '<',
  LTE = '<=',
  GT = '>',
  GTE = '>=',
  EQ = '=',
  NEQ = '!=',
}

/** Lifecycle of a condonation plan (HU-15, functional design F9). */
export enum CondonationPlanStatus {
  DRAFT = 'DRAFT',
  IN_REVIEW = 'IN_REVIEW',
  REJECTED = 'REJECTED',
  /** The operator asked the student to correct a rejected plan. */
  RETURNED = 'RETURNED',
  /** The student answered; the operator checks it before sending it again. */
  CORRECTED = 'CORRECTED',
  APPROVED = 'APPROVED',
  IN_PROGRESS = 'IN_PROGRESS',
  REPORT_SUBMITTED = 'REPORT_SUBMITTED',
  COMPLETED = 'COMPLETED',
  PARTIAL = 'PARTIAL',
  NOT_COMPLETED = 'NOT_COMPLETED',
  /** Withdrawn by the Secretariat with a reason; it no longer counts. */
  ANNULLED = 'ANNULLED',
}

/** Unit of the duration of a condonation plan. */
export enum DurationUnit {
  HOURS = 'HOURS',
  DAYS = 'DAYS',
  WEEKS = 'WEEKS',
  MONTHS = 'MONTHS',
}

/** Semaphore of an evaluated condonation plan. */
export enum TrafficLight {
  GREEN = 'GREEN',
  YELLOW = 'YELLOW',
  RED = 'RED',
}

/** Decision of the Secretariat on a plan in review. */
export enum PlanReviewDecision {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}

export enum EvidenceFileFormat {
  PDF = 'PDF',
  WORD = 'WORD',
  PNG = 'PNG',
  JPG = 'JPG',
}

/** Review status of an evidence (functional design F10). */
export enum EvidenceStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
}

/** Lifecycle status of a student's tracking record for an academic period. */
export enum TrackingRecordStatus {
  OPEN = 'OPEN',
  CLOSURE_REQUESTED = 'CLOSURE_REQUESTED',
  CORRECTION_PENDING = 'CORRECTION_PENDING',
  CLOSED = 'CLOSED',
}

/** Lifecycle status of a cutoff or component grade inside a tracking record. */
export enum CutoffGradeStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
}

/** Calculated academic outcome of a tracking record. */
export enum AcademicStatus {
  PASSED = 'PASSED',
  FAILED = 'FAILED',
  AT_RISK = 'AT_RISK',
}

/** Non-blocking quality warnings emitted when saving grades or metrics. */
export enum TrackingWarningCode {
  SHARP_GRADE_DROP = 'SHARP_GRADE_DROP',
  LOW_ATTENDANCE = 'LOW_ATTENDANCE',
}

/** Final outcome stored when executing promotion for a beneficiary in a period. */
export enum PromotionResult {
  PROMOTED = 'PROMOTED',
  NOT_PROMOTED = 'NOT_PROMOTED',
  EXCEPTION_APPROVED = 'EXCEPTION_APPROVED',
}

/** Pre-execution classification computed from promotion rules (F6 #1). */
export enum PromotionClassification {
  ELIGIBLE = 'ELIGIBLE',
  NOT_ELIGIBLE = 'NOT_ELIGIBLE',
  REQUIRES_DECISION = 'REQUIRES_DECISION',
}

/** Review status of an administrator promotion exception request (F6 #4). */
export enum PromotionExceptionStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/** Dimension of a wellbeing indicator (HU-12, section 8.1 of the design). */
export enum WellbeingDimension {
  WELLBEING = 'WELLBEING',
  LIFE_PROJECT = 'LIFE_PROJECT',
}

/** Scale of a wellbeing value: LOW/MEDIUM/HIGH or an integer from 1 to 5. */
export enum WellbeingScale {
  LEVEL = 'LEVEL',
  NUMERIC = 'NUMERIC',
}

/**
 * Why a wellbeing value is corrected (HU-12). A code instead of free text:
 * the audit log keeps it for good and cannot be cleaned of health details.
 * Provisional list (D-8); only the Zod schema reads most members.
 * @public
 */
export enum WellbeingCorrectionReason {
  DATA_ENTRY_ERROR = 'DATA_ENTRY_ERROR',
  WRONG_SCALE = 'WRONG_SCALE',
  UPDATED_ASSESSMENT = 'UPDATED_ASSESSMENT',
  OTHER = 'OTHER',
}

/** Values of the LEVEL scale (Bajo, Medio, Alto). They are not risk levels. */
export enum WellbeingLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

/** Institutional reports that can be exported (BDV-020, section 9.3). */
export enum ReportType {
  COMPLIANCE = 'COMPLIANCE',
  GRADES = 'GRADES',
  RISK = 'RISK',
  CONDONATION_PLANS = 'CONDONATION_PLANS',
}

/** Lifecycle of a report export, generated in the background (BDV-020). */
export enum ReportExportStatus {
  PENDING = 'PENDING',
  RUNNING = 'RUNNING',
  READY = 'READY',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
  /** Downloaded: the file was deleted right after it was served. */
  DELIVERED = 'DELIVERED',
}

/** How a column of an institutional workbook writes its values. */
export enum WorkbookColumnType {
  TEXT = 'TEXT',
  INTEGER = 'INTEGER',
  DECIMAL = 'DECIMAL',
  PERCENT = 'PERCENT',
  DATE = 'DATE',
  DATE_TIME = 'DATE_TIME',
}
