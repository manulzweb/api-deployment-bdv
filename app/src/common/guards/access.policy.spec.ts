import { AccessPolicy } from './access.policy.js';
import { Permission, PERMISSIONS_BY_ROLE, Role } from '../enums/index.js';
import type { AccessScope, AuthUser } from '../decorators/auth-user.js';

const userWith = (role: Role, scope: AccessScope): AuthUser => ({
  id: 'u',
  sessionId: 's',
  email: 'u@x.co',
  name: 'U',
  role,
  scope,
  permissions: PERMISSIONS_BY_ROLE[role],
});

describe('AccessPolicy', () => {
  const policy = new AccessPolicy();
  const admin = userWith(Role.ADMIN, { type: 'GLOBAL' });
  const operator = userWith(Role.IES_OPERATOR, { type: 'IES', iesId: 'ies-a' });
  const student = userWith(Role.STUDENT, {
    type: 'STUDENT',
    studentId: 's1',
    iesId: 'ies-a',
  });

  it('has(): follows the section 11 matrix', () => {
    expect(policy.has(admin, Permission.AUDIT_LOG_VIEW)).toBe(true);
    expect(policy.has(operator, Permission.AUDIT_LOG_VIEW)).toBe(false);
    expect(policy.has(operator, Permission.TRACKING_RECORD_CREATE)).toBe(true);
    expect(policy.has(student, Permission.SELF_REPORT_FILL)).toBe(true);
    expect(policy.has(null, Permission.REPORTS_VIEW)).toBe(false);
  });

  it('canAccessStudent(): operator only its IES, student only itself', () => {
    expect(
      policy.canAccessStudent(operator, { id: 's1', iesId: 'ies-a' }),
    ).toBe(true);
    expect(
      policy.canAccessStudent(operator, { id: 's2', iesId: 'ies-b' }),
    ).toBe(false);
    expect(policy.canAccessStudent(student, { id: 's1', iesId: 'ies-a' })).toBe(
      true,
    );
    expect(policy.canAccessStudent(student, { id: 's3', iesId: 'ies-a' })).toBe(
      false,
    );
    expect(policy.canAccessStudent(student, { id: 's1', iesId: 'ies-b' })).toBe(
      false,
    );
    expect(policy.canAccessStudent(admin, { id: 's9', iesId: 'ies-z' })).toBe(
      true,
    );
  });

  it('canConfigureGradingModel(): operator only with delegation and in its IES', () => {
    const ies = (id: string, delegatesGradingModel: boolean) => ({
      id,
      delegatesGradingModel,
    });

    expect(policy.canConfigureGradingModel(operator, ies('ies-a', false))).toBe(
      false,
    );
    expect(policy.canConfigureGradingModel(operator, ies('ies-a', true))).toBe(
      true,
    );
    expect(policy.canConfigureGradingModel(operator, ies('ies-b', true))).toBe(
      false,
    );
    expect(policy.canConfigureGradingModel(admin, ies('ies-b', false))).toBe(
      true,
    );
    expect(policy.canConfigureGradingModel(student, ies('ies-a', true))).toBe(
      false,
    );
  });

  describe('Supervisor (section 3.1)', () => {
    const supervisor = userWith(Role.SUPERVISOR, { type: 'GLOBAL' });

    it('approves plans, views reports and exports', () => {
      expect(policy.has(supervisor, Permission.PLAN_APPROVE)).toBe(true);
      expect(policy.has(supervisor, Permission.REPORTS_VIEW)).toBe(true);
      expect(policy.has(supervisor, Permission.EXPORT)).toBe(true);
    });

    it('does not configure, manage students or view the audit log', () => {
      for (const permission of [
        Permission.IES_CONFIGURE,
        Permission.GRADING_MODEL_CONFIGURE,
        Permission.STUDENTS_MANAGE,
        Permission.TRACKING_RECORD_REVIEW,
        Permission.AUDIT_LOG_VIEW,
        Permission.USERS_MANAGE,
      ]) {
        expect(policy.has(supervisor, permission)).toBe(false);
      }
    });

    it('has a global scope over students and IES', () => {
      expect(
        policy.canAccessStudent(supervisor, { id: 's9', iesId: 'ies-z' }),
      ).toBe(true);
      expect(policy.canAccessIes(supervisor, 'ies-z')).toBe(true);
    });

    it('cannot configure the grading model', () => {
      expect(
        policy.canConfigureGradingModel(supervisor, {
          id: 'ies-a',
          delegatesGradingModel: true,
        }),
      ).toBe(false);
    });
  });

  describe('wellbeing indicators (HU-12)', () => {
    const holdersOf = (permission: Permission) =>
      Object.values(Role).filter((role) =>
        PERMISSIONS_BY_ROLE[role].includes(permission),
      );

    it('only the operator registers and corrects them', () => {
      expect(holdersOf(Permission.WELLBEING_RECORD)).toEqual([
        Role.IES_OPERATOR,
      ]);
    });

    it('only the Admin and the operator read them: reports:view is not enough', () => {
      expect(holdersOf(Permission.WELLBEING_VIEW)).toEqual([
        Role.ADMIN,
        Role.IES_OPERATOR,
      ]);
      expect(PERMISSIONS_BY_ROLE[Role.STUDENT]).toContain(
        Permission.REPORTS_VIEW,
      );
      expect(PERMISSIONS_BY_ROLE[Role.SUPERVISOR]).toContain(
        Permission.REPORTS_VIEW,
      );
    });
  });

  describe('user management (HU-21)', () => {
    it('only the Admin holds users:manage', () => {
      const holders = Object.values(Role).filter((role) =>
        PERMISSIONS_BY_ROLE[role].includes(Permission.USERS_MANAGE),
      );
      expect(holders).toEqual([Role.ADMIN]);
    });
  });

  describe('self-report configuration (HU-14)', () => {
    it('only the Admin holds self-report:configure', () => {
      const holders = Object.values(Role).filter((role) =>
        PERMISSIONS_BY_ROLE[role].includes(Permission.SELF_REPORT_CONFIGURE),
      );
      expect(holders).toEqual([Role.ADMIN]);
    });
  });
});
