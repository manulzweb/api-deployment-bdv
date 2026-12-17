import type { BaseEntity } from '../../common/entities/base.entity.js';
import { Role, type UserStatus } from '../../common/enums/index.js';

/**
 * Roles an administrator may assign. STUDENT accounts are created with their
 * beneficiary record (HU-06), never from here.
 */
export const ASSIGNABLE_ROLES = [
  Role.ADMIN,
  Role.SUPERVISOR,
  Role.IES_OPERATOR,
] as const;

/** Platform account as the user management module sees it. */
export interface User extends BaseEntity {
  email: string;
  name: string;
  role: Role;
  status: UserStatus;
  iesId: string | null;
  studentId: string | null;
}
