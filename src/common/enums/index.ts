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
  STUDENTS_MANAGE = 'students:manage',
  TRACKING_RECORD_CREATE = 'tracking-record:create',
  TRACKING_RECORD_REVIEW = 'tracking-record:review',
  PERIOD_CLOSURE_REQUEST = 'period-closure:request',
  PERIOD_CLOSURE_APPROVE = 'period-closure:approve',
  PERIOD_REOPEN = 'period:reopen', // section 13: Admin only
  PROMOTION_RUN = 'promotion:run',
  PROMOTION_APPROVE_EXCEPTION = 'promotion:approve-exception',
  SELF_REPORT_FILL = 'self-report:fill',
  PLAN_EDIT = 'plan:edit',
  PLAN_ACTIVITIES_RECORD = 'plan:activities:record',
  PLAN_APPROVE = 'plan:approve',
  EVIDENCE_UPLOAD = 'evidence:upload',
  REPORTS_VIEW = 'reports:view',
  EXPORT = 'export',
  AUDIT_LOG_VIEW = 'audit-log:view',
  USERS_MANAGE = 'users:manage', // HU-21: Admin only
}

/** Section 11 matrix: the permissions of each role. */
export const PERMISSIONS_BY_ROLE: Record<Role, Permission[]> = {
  [Role.ADMIN]: [
    Permission.IES_CONFIGURE,
    Permission.GRADING_MODEL_CONFIGURE,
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
  ],
  // Section 3.1: approves or rejects plans, reviews risk, views and exports reports.
  [Role.SUPERVISOR]: [
    Permission.PLAN_APPROVE,
    Permission.REPORTS_VIEW, // includes the risk review
    Permission.EXPORT,
  ],
  [Role.IES_OPERATOR]: [
    Permission.GRADING_MODEL_CONFIGURE, // only if its IES delegates it (see access.policy.ts)
    Permission.STUDENTS_MANAGE,
    Permission.TRACKING_RECORD_CREATE,
    Permission.PERIOD_CLOSURE_REQUEST,
    Permission.PROMOTION_RUN,
    Permission.PLAN_EDIT,
    Permission.EVIDENCE_UPLOAD,
    Permission.REPORTS_VIEW,
    Permission.EXPORT,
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
 * Provisional statuses of a beneficiary (HU-06); transitions are pending.
 * Only the Zod schema reads the members for now.
 * @public
 */
export enum BeneficiaryStatus {
  ACTIVE = 'ACTIVE',
  DEFERRED = 'DEFERRED',
  SUSPENDED = 'SUSPENDED',
  BENEFIT_LOST = 'BENEFIT_LOST',
  WITHDRAWN = 'WITHDRAWN',
  GRADUATED = 'GRADUATED',
  CONDONED = 'CONDONED',
}
