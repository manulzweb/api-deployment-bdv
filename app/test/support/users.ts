import { PERMISSIONS_BY_ROLE, Role } from '../../src/common/enums/index.js';

function buildUser(role: Role, scope: AccessScope): AuthUser {
  return {
    id: `user-${role.toLowerCase()}`,
    sessionId: 'session-1',
    email: `${role.toLowerCase()}@example.com`,
    name: role,
    role,
    scope,
    permissions: PERMISSIONS_BY_ROLE[role],
  };
}

export const adminUser = buildUser(Role.ADMIN, { type: 'GLOBAL' });

export const operatorOf = (iesId: string): AuthUser =>
  buildUser(Role.IES_OPERATOR, { type: 'IES', iesId });
import type {
  AccessScope,
  AuthUser,
} from '../../src/common/decorators/index.js';

export const studentOf = (iesId: string): AuthUser =>
  buildUser(Role.STUDENT, { type: 'STUDENT', studentId: 'student-1', iesId });

export const supervisorUser = buildUser(Role.SUPERVISOR, { type: 'GLOBAL' });
