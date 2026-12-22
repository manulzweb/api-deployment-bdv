import type { AuthContextCache } from '../../../common/ports/auth-context-cache.js';
import { NoAuthContextCache } from '../../../common/utils/pass-through-caches.js';

/** Lets the Better Auth instance, built before the container, drop cached sessions. */
export class SessionChangeHooks {
  private cache: AuthContextCache = new NoAuthContextCache();

  use(cache: AuthContextCache): void {
    this.cache = cache;
  }

  changing(userId: string): Promise<void> {
    return this.cache.changing(userId);
  }
}
