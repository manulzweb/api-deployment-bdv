import {
  PERMISSIONS_BY_ROLE,
  Role,
} from '../../src/modules/auth/constants/roles.constants.js';
import type { AccessScope, AuthUser } from '../../src/modules/auth/index.js';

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
