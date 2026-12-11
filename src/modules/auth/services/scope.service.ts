import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import type { AuthUser } from '../../../common/decorators/auth-user.js';
import { AccessPolicy } from '../../../common/guards/access.policy.js';

/**
 * SECURITY LAYER 6: data scope (rule 12).
 *
 * @RequirePermission() says WHAT the user may do; this service says ON WHICH
 * records.
 *
 * - Read the record (student, IES…) from the database, never from the body.
 * - Outside the scope answer 404, not 403, so the record is not revealed.
 */
@Injectable()
export class ScopeService {
  constructor(private readonly authorization: AuthorizationService) {}

  /**
   * Filter for lists. Add it to the query:
   *   repository.findAll({ ...scope.filterFor(user) })
   */
  filterFor(user: AuthUser): { iesId?: string; studentId?: string } {
    if (user.scope.type === 'IES') {
      return { iesId: user.scope.iesId };
    }
    if (user.scope.type === 'STUDENT') {
      return { studentId: user.scope.studentId };
    }
    return {}; // GLOBAL: no filter
  }

  /** Throws 404 when the IES is outside the user's scope. */
  async assertIesAccess(user: AuthUser, iesId: string): Promise<void> {
    const allowed = await this.authorization.can(
      AccessPolicy,
      'canAccessIes',
      user,
      iesId,
    );
    if (!allowed) {
      throw new NotFoundException();
    }
  }

  /** Throws 404 when the student is outside the user's scope. */
  async assertStudentAccess(
    user: AuthUser,
    student: { id: string; iesId: string },
  ): Promise<void> {
    const allowed = await this.authorization.can(
      AccessPolicy,
      'canAccessStudent',
      user,
      student,
    );
    if (!allowed) {
      throw new NotFoundException();
    }
  }

  /** Throws 403 when the user cannot configure the grading model of that IES. */
  async assertCanConfigureGradingModel(
    user: AuthUser,
    ies: { id: string; delegatesGradingModel: boolean },
  ): Promise<void> {
    await this.authorization.authorize(
      AccessPolicy,
      'canConfigureGradingModel',
      user,
      ies,
    );
  }
}
