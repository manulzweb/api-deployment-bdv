import { Injectable, Optional } from '@nestjs/common';
import { AuthContextCache } from '../../../common/ports/auth-context-cache.js';
import { NoAuthContextCache } from '../../../common/utils/pass-through-caches.js';
import { AuthenticationError } from '@nestjs/authentication';
import {
  PERMISSIONS_BY_ROLE,
  Role,
  UserStatus,
} from '../../../common/enums/index.js';
import type {
  AccessScope,
  AuthUser,
} from '../../../common/decorators/auth-user.js';
import { SessionDao } from '../dao/session.dao.js';
import { UserDao } from '../dao/user.dao.js';
import {
  userRecordSchema,
  type ValidUserRecord,
} from '../schemas/user-record.schema.js';

/**
 * SECURITY LAYERS 3 and 4
 *
 * Called AFTER the signature check (layers 1 and 2, in /providers) with the
 * signed user and session ids. It checks the database:
 *
 *   Layer 3: the session exists, has not expired and belongs to that user.
 *            (After a logout the session no longer exists.)
 *   Layer 4: the user exists, is ACTIVE and has a valid role.
 *
 * It then builds the AuthUser with the role and permissions READ FROM THE
 * DATABASE, or returns null and the guard answers 401.
 */
@Injectable()
export class AuthenticatedUserService {
  constructor(
    private readonly sessions: SessionDao,
    private readonly users: UserDao,
    @Optional()
    private readonly cache: AuthContextCache = new NoAuthContextCache(),
  ) {}

  async find(userId: string, sessionId: string): Promise<AuthUser | null> {
    const cached = await this.cache.lookup(userId, sessionId);
    if (cached.user) return cached.user;

    // Layers 3 and 4 read independent rows: fetch them in one round trip.
    const [session, record] = await Promise.all([
      this.sessions.findById(sessionId),
      this.users.findById(userId),
    ]);

    // ---- Layer 3: session ----
    if (!session) {
      return null; // closed or revoked
    }
    if (session.userId !== userId) {
      return null; // somebody else's session
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      return null; // expired
    }

    // ---- Layer 4: user ----
    if (!record) {
      return null;
    }
    // Fails closed: a missing or unknown status counts as deactivated.
    if (record.status !== UserStatus.ACTIVE) {
      return null;
    }
    const validated = userRecordSchema.safeParse(record);
    if (!validated.success) {
      throw misconfiguredAccount('The user has an unknown role');
    }
    const user = validated.data;

    const authUser: AuthUser = {
      id: user.id,
      sessionId: session.id,
      email: user.email,
      name: user.name,
      role: user.role,
      scope: scopeFor(user),
      permissions: PERMISSIONS_BY_ROLE[user.role],
    };
    await cached.store(authUser, session.expiresAt);
    return authUser;
  }
}

/**
 * Data each role may see (rule 12). Every role has an explicit case: a new
 * role without a scope does not compile, instead of getting GLOBAL access.
 */
function scopeFor(user: ValidUserRecord): AccessScope {
  switch (user.role) {
    case Role.ADMIN:
    case Role.SUPERVISOR: // Secretariat: sees every IES
      return { type: 'GLOBAL' };

    case Role.IES_OPERATOR:
      if (!user.iesId) {
        throw misconfiguredAccount('The IES operator has no IES assigned');
      }
      return { type: 'IES', iesId: user.iesId };

    case Role.STUDENT:
      if (!user.studentId) {
        throw misconfiguredAccount('The student has no student record');
      }
      return { type: 'STUDENT', studentId: user.studentId, iesId: user.iesId };

    default: {
      const unscoped: never = user.role;
      throw misconfiguredAccount(`The role ${String(unscoped)} has no scope`);
    }
  }
}

/** 401 with a clear code, so the account is fixed in the database. */
function misconfiguredAccount(message: string): AuthenticationError {
  return new AuthenticationError(message, { code: 'misconfigured_account' });
}
