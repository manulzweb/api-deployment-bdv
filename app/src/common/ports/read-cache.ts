export interface CacheEntry {
  /** Group dropped as a whole by `invalidate`. */
  namespace: string;
  /** Everything that changes the result, including who asks. */
  key: string;
  ttlSeconds: number;
  /** Asked after loading; false answers the value without storing it. */
  keep?: () => Promise<boolean>;
}

/** Cache of reads that can be rebuilt from PostgreSQL. */
export abstract class ReadCache {
  abstract getOrLoad<T>(entry: CacheEntry, load: () => Promise<T>): Promise<T>;
  /** Call it after the change is committed. */
  abstract invalidate(namespace: string): Promise<void>;
}

/** Answers the result of `change` after dropping the namespace. */
export async function invalidatingAfter<T>(
  cache: ReadCache,
  namespace: string,
  change: Promise<T>,
): Promise<T> {
  const result = await change;
  await cache.invalidate(namespace);
  return result;
}
