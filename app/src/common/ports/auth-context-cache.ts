import type { AuthUser } from '../decorators/auth-user.js';

export interface CachedAuthContext {
  /** Set on a hit. */
  user: AuthUser | null;
  /** Stores what was read from the database, unless the user changed meanwhile. */
  store(user: AuthUser, sessionExpiresAt: Date): Promise<void>;
}

/** The session, role and scope of a request, so they are not read every time. */
export abstract class AuthContextCache {
  abstract lookup(
    userId: string,
    sessionId: string,
  ): Promise<CachedAuthContext>;
  /**
   * Call it BEFORE changing the sessions, role, status, IES or email of a user.
   * Drops what is cached and keeps the user out of the cache for a while, so a
   * read made before the change commits cannot be stored.
   */
  abstract changing(userId: string): Promise<void>;
}
