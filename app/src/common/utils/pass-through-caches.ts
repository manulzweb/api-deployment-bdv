import {
  AuthContextCache,
  type CachedAuthContext,
} from '../ports/auth-context-cache.js';
import { ReadCache, type CacheEntry } from '../ports/read-cache.js';

/** Without Redis every read goes to the database. */
export class PassThroughReadCache extends ReadCache {
  getOrLoad<T>(_entry: CacheEntry, load: () => Promise<T>): Promise<T> {
    return load();
  }

  invalidate(): Promise<void> {
    return Promise.resolve();
  }
}

export class NoAuthContextCache extends AuthContextCache {
  lookup(): Promise<CachedAuthContext> {
    return Promise.resolve({ user: null, store: () => Promise.resolve() });
  }

  changing(): Promise<void> {
    return Promise.resolve();
  }
}
