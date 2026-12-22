import { Policy } from '@nestjs/authorization';
import { Permission, Role } from '../enums/index.js';
import type { AuthUser } from '../decorators/auth-user.js';

/**
 * SECURITY LAYERS 5 and 6: access rules.
 *
 * Every method answers true (allowed) or false (denied). The user has already
 * passed layers 1 to 4, so its role comes from the database.
 *
 *   Layer 5, permission: has()                       → routes with @RequirePermission()
 *   Layer 6, scope:      canAccessIes(),
 *                        canAccessStudent(),
 *                        canConfigureGradingModel() → services, through ScopeService
 */
@Policy()
export class AccessPolicy {
  /**
   * Layer 5: does the user's role include any of these permissions?
   * The guard also evaluates it without a user, hence `null`.
   */
  has(user: AuthUser | null, ...permissions: Permission[]): boolean {
    if (!user) {
      return false;
    }
    return permissions.some((permission) =>
      user.permissions.includes(permission),
    );
  }

  /** Layer 6: an IES operator only works on its own IES. */
  canAccessIes(user: AuthUser, iesId: string): boolean {
    if (user.scope.type === 'GLOBAL') {
      return true;
    }
    if (user.scope.type === 'IES') {
      return user.scope.iesId === iesId;
    }
    return false;
  }

  /** Layer 6: an operator reaches the students of its IES; a student, itself. */
  canAccessStudent(
    user: AuthUser,
    student: { id: string; iesId: string },
  ): boolean {
    if (user.scope.type === 'GLOBAL') {
      return true;
    }
    if (user.scope.type === 'IES') {
      return user.scope.iesId === student.iesId;
    }
    return (
      user.scope.studentId === student.id && user.scope.iesId === student.iesId
    );
  }

  /** Section 11: an operator configures the model only if its IES delegates it. */
  canConfigureGradingModel(
    user: AuthUser,
    ies: { id: string; delegatesGradingModel: boolean },
  ): boolean {
    if (user.role === Role.ADMIN) {
      return true;
    }
    if (user.role !== Role.IES_OPERATOR) {
      return false;
    }
    return ies.delegatesGradingModel && this.canAccessIes(user, ies.id);
  }
}
